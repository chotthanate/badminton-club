import {createClient} from "npm:@supabase/supabase-js@2.110.6";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization,x-client-info,apikey,content-type"};
const json=(value:unknown,status=200)=>new Response(JSON.stringify(value),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
Deno.serve(async(request)=>{
 if(request.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(request.method!=="POST")return json({error:"Method not allowed"},405);
 try{
  const authorization=request.headers.get("Authorization") || "";
  const client=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_ANON_KEY")!,{global:{headers:{Authorization:authorization}},auth:{persistSession:false}});
  const {data:{user},error}=await client.auth.getUser();
  if(error || !user)return json({error:"กรุณาเข้าสู่ระบบ"},401);
  const {data:profile}=await client.from("academy_profiles").select("role,internal_email,registration_completed_at").eq("user_id",user.id).eq("active",true).single();
  if(!profile)return json({error:"ไม่พบบัญชี"},403);
  const body=await request.json();
  if(body.password){
   if(!profile.internal_email.endsWith("@academy.invalid"))return json({error:"บัญชีนี้ต้องเปลี่ยนรหัสผ่านจากระบบเดิม"},403);
   if(String(body.password).length<8 || String(body.password).length>72)return json({error:"รหัสผ่านต้องมี 8–72 ตัวอักษร"},400);
   const {error:passwordError}=await client.auth.updateUser({password:String(body.password)});
   if(passwordError)return json({error:"ตั้งรหัสผ่านไม่สำเร็จ กรุณาลองอีกครั้ง"},400);
  }else if(!profile.registration_completed_at && profile.role==='student')return json({error:"กรุณาตั้งรหัสผ่านสำหรับบัญชีใหม่"},400);
  const {error:saveError}=await client.rpc("academy_save_registration",{p_data:{username:body.username,nickname:body.nickname,fullName:body.fullName,age:body.age,gender:body.gender,phone:body.phone,bloodGroup:body.bloodGroup,emergencyName:body.emergencyName,emergencyPhone:body.emergencyPhone,emergencyRelationship:body.emergencyRelationship}});
  if(saveError)return json({error:saveError.code==='23505'?"Username นี้ถูกใช้แล้ว กรุณาเลือกชื่อใหม่":"บันทึกไม่สำเร็จ กรุณาตรวจข้อมูลให้ครบ"},400);
  return json({ok:true});
 }catch{return json({error:"บันทึกข้อมูลไม่สำเร็จ กรุณาลองอีกครั้ง"},500);}
});
