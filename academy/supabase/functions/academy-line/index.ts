import { createClient } from "npm:@supabase/supabase-js@2.110.6";
import { verifyLineIdentity, lineSignIn } from "../_shared/lineAuth.js";
import { academyClassCard, academyCommand, academyPaymentCard } from "../_shared/classCard.js";
const corsHeaders={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type, x-line-signature"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...corsHeaders,"Content-Type":"application/json","Cache-Control":"no-store"}});
const encoder=new TextEncoder();
async function validLineSignature(body:string,signature:string|null,secret:string){
 if(!signature || !secret)return false;
 const key=await crypto.subtle.importKey("raw",encoder.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const digest=await crypto.subtle.sign("HMAC",key,encoder.encode(body));
 const expected=btoa(String.fromCharCode(...new Uint8Array(digest)));
 if(expected.length!==signature.length)return false;
 let mismatch=0;for(let i=0;i<expected.length;i++)mismatch|=expected.charCodeAt(i)^signature.charCodeAt(i);
 return mismatch===0;
}
async function reply(replyToken:string,messages:any[]){
 if(!replyToken) return;
 const response=await fetch("https://api.line.me/v2/bot/message/reply",{method:"POST",headers:{Authorization:`Bearer ${Deno.env.get("LINE_CHANNEL_ACCESS_TOKEN")}`,"Content-Type":"application/json"},body:JSON.stringify({replyToken,messages}),signal:AbortSignal.timeout(5000)});
 if(!response.ok) throw new Error("line_reply_failed");
}
Deno.serve(async(request)=>{
 if(request.method==="OPTIONS")return new Response("ok",{headers:corsHeaders});
 if(request.method!=="POST")return json({error:"Method not allowed"},405);
 const rawBody=await request.text();let body:any;
 try{body=JSON.parse(rawBody);}catch{return json({error:"Invalid JSON"},400);}
 const admin=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false,autoRefreshToken:false}});
 if(["sign_in","resume","link"].includes(body.action)){
  try{
   const identity=await verifyLineIdentity(String(body.idToken || ""),Deno.env.get("LINE_LOGIN_CHANNEL_ID") || "", fetch, String(body.lineAccessToken || ""));
   if(body.action==="sign_in" || body.action==="resume")return json({login:await lineSignIn(admin,identity,{allowCreate:body.action==="sign_in"})});
   const token=(request.headers.get("Authorization") || "").replace(/^Bearer\s+/i,"");
   const {data:{user},error:authError}=await admin.auth.getUser(token);
   if(authError || !user)return json({error:"กรุณาเข้าสู่ระบบ"},401);
   const {data:current,error:lookupError}=await admin.from("academy_line_accounts").select("line_user_id").eq("user_id",user.id).maybeSingle();
   if(lookupError)throw new Error("อ่านการเชื่อมบัญชีไม่สำเร็จ");
   if(current && current.line_user_id!==identity.lineUserId)throw new Error("บัญชีนี้เชื่อม LINE อื่นอยู่แล้ว กรุณาติดต่อแอดมิน");
   const {data:profile,error:profileError}=await admin.from("academy_profiles").select("active").eq("user_id",user.id).maybeSingle();
   if(profileError || !profile?.active)return json({error:"ไม่พบบัญชี Badminton Class ที่ใช้งานได้"},403);
   if(!current){const {error}=await admin.from("academy_line_accounts").insert({user_id:user.id,line_user_id:identity.lineUserId});if(error)throw new Error("LINE นี้อาจเชื่อมกับบัญชีอื่นแล้ว กรุณาติดต่อแอดมิน");}
   return json({ok:true});
  }catch(error){return json({error:error.message || "เข้าสู่ระบบ LINE ไม่สำเร็จ"},400);}
 }
 if(!await validLineSignature(rawBody,request.headers.get("X-Line-Signature"),Deno.env.get("LINE_CHANNEL_SECRET") || ""))return json({error:"Invalid signature"},401);
 const groups=(Deno.env.get("ACADEMY_LINE_GROUP_IDS") || "").split(",").map((x)=>x.trim()).filter(Boolean);
 const liffId=Deno.env.get("ACADEMY_LINE_LIFF_ID") || "";
 try{
  for(const event of body.events || []){
   if(event.type!=="message" || event.message?.type!=="text")continue;
   const groupId=event.source?.groupId;
   if(groupId ? !groups.includes(groupId) : event.source?.type!=="user")continue;
   const command=academyCommand(event.message.text);
   if(!command)continue;
   if(!groupId && !["ลงชื่อเรียน","เปิดลงชื่อเรียน","เปิดลงทะเบียนเรียน","ลงทะเบียนเรียน","ดูคลาส","คลาสเรียน","รายชื่อเรียนวันนี้","ยกเลิกลงชื่อเรียน","ชำระค่าเรียน","แจ้งโอนค่าเรียน","ยอดค่าเรียน","เมนูเรียนแบด"].includes(String(event.message.text).trim()))continue;
   if(command==="classes"){
    const {data:sessions,error}=await admin.from("academy_sessions").select("id,session_date,starts_at,ends_at,venue,service_fee_satang").eq("status","open").gt("starts_at",new Date().toISOString()).order("starts_at").limit(5);
    if(error)throw new Error("academy_classes_read_failed");
    await reply(event.replyToken,sessions?.length?sessions.map((session)=>academyClassCard(session,liffId)):[{type:"text",text:"ยังไม่มีคลาสเรียนที่เปิดลงชื่อ"}]);
   }else if(command==="payments"){
    await reply(event.replyToken,[academyPaymentCard(liffId)]);
   }else{
    if(!/^\d+-[A-Za-z0-9]+$/.test(liffId))throw new Error("academy_liff_not_configured");
    const url=new URL(`https://liff.line.me/${liffId}`);url.searchParams.set("app","academy");if(command==="payments")url.searchParams.set("view","payments");
    await reply(event.replyToken,[{type:"text",text:command==="help"?`คำสั่งเรียนแบด\n• ลงชื่อเรียน\n• ดูคลาส\n• ยกเลิกลงชื่อเรียน\n• ชำระค่าเรียน\n${url.href}`:command==="cancel"?`เปิดคลาสที่ลงชื่อไว้ แล้วกดยกเลิกและยืนยันในเว็บ\n${url.href}`:`ดูยอดค่าเรียนและแนบสลิปส่วนตัว\n${url.href}`}]);
   }
  }
  return json({ok:true});
 }catch{console.error("academy_webhook_failed");return json({error:"Academy temporarily unavailable"},503);}
});
