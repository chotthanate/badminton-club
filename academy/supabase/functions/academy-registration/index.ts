import {createClient} from "npm:@supabase/supabase-js@2.110.6";
import {classAuthPassword} from "../_shared/accountPassword.js";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization,x-client-info,apikey,content-type"};
const json=(value:unknown,status=200)=>new Response(JSON.stringify(value),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
Deno.serve(async(request)=>{
 if(request.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(request.method!=="POST")return json({error:"Method not allowed"},405);
 try{
  const authorization=request.headers.get("Authorization") || "";
  const url=Deno.env.get("SUPABASE_URL")!;
  const client=createClient(url,Deno.env.get("SUPABASE_ANON_KEY")!,{global:{headers:{Authorization:authorization}},auth:{persistSession:false}});
  const token=/^Bearer (\S+)$/i.exec(authorization)?.[1];
  if(!token)return json({error:"กรุณาเข้าสู่ระบบ"},401);
  const {data:{user},error}=await client.auth.getUser(token);
  if(error || !user)return json({error:"กรุณาเข้าสู่ระบบ"},401);
  const {data:profile}=await client.from("academy_profiles").select("role,internal_email,username").eq("user_id",user.id).eq("active",true).single();
  if(!profile)return json({error:"ไม่พบบัญชี"},403);
  const body=await request.json();
  if(body.action==='account'){
   const username=String(body.username || '').trim().toLowerCase();
   if(!/^[a-z0-9._-]{3,40}$/.test(username))return json({error:'Username ต้องมีตัวอักษรอังกฤษ ตัวเลข จุด หรือขีด 3–40 ตัว'},400);
   const admin=createClient(url,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false}});
   const {data:existing,error:lookupError}=await admin.from('academy_profiles').select('user_id').eq('username',username).maybeSingle();
   if(lookupError)return json({error:'ตรวจ Username ไม่สำเร็จ กรุณาลองใหม่'},500);
   if(existing && existing.user_id!==user.id)return json({error:'Username นี้ถูกใช้แล้ว'},400);
   let passwordSaved=false;
   if(body.password){
    if(!profile.internal_email.endsWith('@academy.invalid'))return json({error:'บัญชีนี้ต้องเปลี่ยนรหัสผ่านจากระบบตีแบดเดิม'},403);
    if(Array.from(String(body.password)).length<4 || String(body.password).length>72)return json({error:'รหัสผ่านต้องมี 4–72 ตัวอักษร'},400);
    const password=await classAuthPassword(String(body.password),profile.internal_email,Deno.env.get('ACADEMY_PASSWORD_PEPPER') || '');
    const {error:passwordError}=await admin.auth.admin.updateUserById(user.id,{password,app_metadata:{...user.app_metadata,academy_password_version:1}});
    if(passwordError)return json({error:'ตั้งรหัสผ่านไม่สำเร็จ กรุณาลองอีกครั้ง'},400);
    passwordSaved=true;
   }
   const {error:saveError}=await client.rpc('academy_save_account_username',{p_username:username});
   if(saveError)return json({error:passwordSaved?'ตั้งรหัสผ่านแล้ว แต่บันทึก Username ไม่สำเร็จ กรุณาลองบันทึกใหม่':'บันทึก Username ไม่สำเร็จ กรุณาลองใหม่'},400);
   return json({ok:true,username});
  }
  const {error:saveError}=await client.rpc("academy_save_registration",{p_data:{nickname:body.nickname,fullName:body.fullName,birthDate:body.birthDate,gender:body.gender,phone:body.phone,bloodGroup:body.bloodGroup,bloodGroupOther:body.bloodGroupOther,emergencyPhone:body.emergencyPhone,emergencyRelationship:body.emergencyRelationship,emergencyPhone2:body.emergencyPhone2,emergencyRelationship2:body.emergencyRelationship2}});
  if(saveError)return json({error:'บันทึกไม่สำเร็จ กรุณาตรวจวันเกิดและข้อมูลติดต่อให้ครบ'},400);
  return json({ok:true});
 }catch{return json({error:"บันทึกข้อมูลไม่สำเร็จ กรุณาลองอีกครั้ง"},500);}
});
