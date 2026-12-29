import {classHome} from "./demoMode.js";
import {PaymentChannelSettings,UserRoleSettings} from "./AdminSettings.jsx";
import React,{useState} from "react";
export default function AccountSettings({user,repository,onSaved,notify}){
 const [open,setOpen]=useState("");const [username,setUsername]=useState(user.username?.startsWith('line_')?'':user.username || '');const [password,setPassword]=useState('');const [confirm,setConfirm]=useState('');const [error,setError]=useState('');const [busy,setBusy]=useState(false);
 const submit=async(event)=>{
  event.preventDefault();
  if(busy)return;
  setError("");
  if(password!==confirm){
    setError("รหัสผ่านทั้งสองช่องไม่ตรงกัน");
    return;
  }
  setBusy(true);
  try {
    const result=await repository.saveAccount({username,password,userId:user.id});
    setUsername(result.username);
    setPassword("");
    setConfirm("");
    await onSaved(result);
    if(!result.needsSignIn)notify("บันทึกบัญชีแล้ว");
  }catch(caught){
    setError(caught.message);
  }finally{
    setBusy(false);
  }
 };
 return <section className="page"><h1>ตั้งค่า</h1>{!open?<div className="settings-menu">{repository.mode !== "demo" && <a href={classHome(window.location.pathname)+"?demo=1"} className="card account-menu demo-entry"><strong>โหมดทดลอง</strong><span>ลองเป็นแอดมิน ครู หรือนักเรียนด้วยข้อมูลตัวอย่าง</span></a>}<button className="card account-menu" onClick={()=>setOpen("account")}><strong>บัญชี</strong><span>ตั้ง Username / รหัสผ่านสำหรับเข้าสู่ระบบ</span></button>{user.role==="admin"&&<><button className="card account-menu" onClick={()=>setOpen("payment")}><strong>ช่องทางชำระเงิน</strong></button><button className="card account-menu" onClick={()=>setOpen("users")}><strong>จัดการบัญชีผู้ใช้</strong></button></>}</div>:open==="payment"?<PaymentChannelSettings repository={repository} notify={notify} onBack={()=>setOpen("")}/>:open==="users"?<UserRoleSettings user={user} repository={repository} notify={notify} onSaved={onSaved} onBack={()=>setOpen("")}/>:<form className="card registration-form" onSubmit={submit}><h2>บัญชี</h2><label>Username<input value={username} onChange={(e)=>setUsername(e.target.value)} pattern="[a-zA-Z0-9._-]{3,40}" minLength={3} maxLength={40} autoComplete="username" required/></label><label>รหัสผ่านใหม่<input type="password" value={password} onChange={(e)=>setPassword(e.target.value)} minLength={4} maxLength={72} autoComplete="new-password" required={user.username?.startsWith('line_')}/></label><label>ยืนยันรหัสผ่าน<input type="password" value={confirm} onChange={(e)=>setConfirm(e.target.value)} minLength={4} maxLength={72} autoComplete="new-password" required={Boolean(password)}/></label>{error&&<p className="error-text" role="alert">{error}</p>}<div className="registration-actions"><button type="button" disabled={busy} onClick={()=>setOpen("")}>กลับ</button><button className="primary" disabled={busy}>{busy?'กำลังบันทึก…':'บันทึกบัญชี'}</button></div></form>}</section>;
}
