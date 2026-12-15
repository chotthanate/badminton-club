import React,{useEffect,useState} from "react";
import {readPaymentQr} from "./paymentChannel.js";

export const ROLE_LABELS = {student:"นักเรียน",teacher:"ผู้สอน",admin:"แอดมิน"};

export function PaymentChannelSettings({repository,notify,onBack}){
  const [saved,setSaved]=useState(null);
  const [draft,setDraft]=useState(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  async function load(){
    setError("");
    try {
      const channel=await repository.getPaymentChannel();
      setSaved(channel);setDraft(channel.updated_at?channel:{...channel,bank_name:"",account_number:"",account_name:""});
    }catch(caught){setError(caught.message);}
  }
  useEffect(()=>{void load();},[repository]);
  async function chooseQr(event){
    const file=event.target.files?.[0];event.target.value="";
    if(!file)return;
    setBusy(true);setError("");
    try{const qr=await readPaymentQr(file);setDraft((current)=>({...current,qr_image:qr}));}
    catch(caught){setError(caught.message);}
    finally{setBusy(false);}
  }
  async function submit(event){
    event.preventDefault();if(busy)return;
    setBusy(true);setError("");
    try{
      const result=await repository.savePaymentChannel(draft,saved.updated_at);
      setDraft(result);setSaved(result);notify("บันทึกช่องทางชำระเงินแล้ว");
    }catch(caught){setError(caught.message);}
    finally{setBusy(false);}
  }
  const accountChanged=draft && saved && (draft.account_number!==saved.account_number || draft.bank_name!==saved.bank_name || draft.account_name!==saved.account_name);
  const staleQr=accountChanged && draft.qr_image && draft.qr_image===saved.qr_image;
  return <form className="card registration-form" onSubmit={submit}>
    <h2>ช่องทางชำระเงิน</h2>
    {saved && <p role="status">{saved.updated_at?"อ่านข้อมูลที่บันทึกจากระบบแล้ว":"ยังไม่มีช่องทางชำระเงินที่บันทึกในระบบ"}</p>}
    {draft && <fieldset className="class-session-fields registration-form" disabled={busy}>
      <label>ธนาคาร<input required maxLength={100} value={draft.bank_name} onChange={(e)=>setDraft({...draft,bank_name:e.target.value})}/></label>
      <label>เลขบัญชี<input required inputMode="numeric" maxLength={30} value={draft.account_number} onChange={(e)=>setDraft({...draft,account_number:e.target.value})}/></label>
      <label>ชื่อบัญชี<input required maxLength={150} value={draft.account_name} onChange={(e)=>setDraft({...draft,account_name:e.target.value})}/></label>
      <label className="qr-file-label">รูป QR Code<input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={chooseQr}/></label>
      {draft.qr_image && <div className="academy-qr"><img src={draft.qr_image} alt="ตัวอย่าง QR Code ชำระเงิน"/><button type="button" disabled={busy} onClick={()=>setDraft({...draft,qr_image:null})}>นำรูปออก</button></div>}
      {staleQr && <p role="alert" className="error-text">บัญชีเปลี่ยนแล้ว กรุณาเลือกรูป QR ใหม่หรือนำรูปเดิมออก</p>}
    </fieldset>}
    {error&&<p role="alert" className="error-text">{error}</p>}
    <div className="registration-actions">
      <button type="button" disabled={busy} onClick={onBack}>กลับ</button>
      {draft&&error&&<button type="button" disabled={busy} onClick={()=>{if(window.confirm("โหลดข้อมูลจากระบบและทิ้งการแก้ไขที่ยังไม่บันทึก?"))void load();}}>โหลดข้อมูลล่าสุด</button>}
      {draft?<button className="primary" disabled={busy||Boolean(staleQr)}>{busy?"กำลังบันทึก…":"บันทึก"}</button>:error&&<button type="button" onClick={load}>โหลดอีกครั้ง</button>}
    </div>
  </form>;
}

export function UserRoleSettings({user,repository,notify,onBack,onSaved}){
  const [accounts,setAccounts]=useState([]);
  const [query,setQuery]=useState("");
  const [draft,setDraft]=useState(null);
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(true);
  const load=async()=>{
    setBusy(true);setError("");
    try{setAccounts(await repository.listProfiles());}catch(caught){setError(caught.message);}finally{setBusy(false);}
  };
  useEffect(()=>{void load();},[repository]);
  async function submit(event){
    event.preventDefault();if(busy)return;
    if(!window.confirm("บันทึกชื่อและสิทธิของ "+draft.displayName+" ใช่ไหม?"))return;
    setBusy(true);setError("");
    try{
      await repository.updateAccountRoles(draft);
      setAccounts((rows)=>rows.map((row)=>row.id===draft.id?draft:row));
      setDraft(null);
      await onSaved();
      notify("บันทึกสิทธิบัญชีแล้ว");
    }catch(caught){setError(caught.message);}
    finally{setBusy(false);}
  }
  const filtered=accounts.filter((item)=>[item.username,item.displayName].some((value)=>value?.toLowerCase().includes(query.trim().toLowerCase())));
  return <article className="card registration-form">
    <h2>จัดการบัญชีผู้ใช้</h2>
    {draft?<form className="registration-form" onSubmit={submit}>
      <label>ชื่อแสดง<input required maxLength={100} value={draft.displayName} onChange={(e)=>setDraft({...draft,displayName:e.target.value})}/></label>
      <fieldset className="role-options"><legend>สิทธิการใช้งาน</legend>
        {Object.entries(ROLE_LABELS).map(([role,label])=><label key={role}>
          <input type="checkbox" checked={draft.roles.includes(role)} disabled={busy||(role==="admin"&&draft.id===user.id)} onChange={(e)=>setDraft({...draft,roles:e.target.checked?[...draft.roles,role]:draft.roles.filter((item)=>item!==role)})}/>
          {label}
        </label>)}
      </fieldset>
      <div className="registration-actions"><button type="button" disabled={busy} onClick={()=>{setDraft(null);setError("");}}>กลับ</button><button className="primary" disabled={busy||!draft.roles.length}>บันทึกสิทธิ</button></div>
    </form>:<>
      <label>ค้นหาชื่อหรือ Username<input type="search" value={query} onChange={(e)=>setQuery(e.target.value)}/></label>
      {filtered.map((account)=><button className="account-menu" key={account.id} onClick={()=>{setDraft({...account,roles:account.roles||[account.role]});setError("");}}>
        <strong>{account.displayName} · @{account.username}</strong>
        <span>{(account.roles||[account.role]).map((role)=>ROLE_LABELS[role]).join(" · ")}</span>
      </button>)}
      {!filtered.length && <p>{busy?"กำลังโหลดบัญชี…":"ไม่พบบัญชี"}</p>}
      <div className="registration-actions"><button type="button" onClick={onBack}>กลับ</button>{error&&<button type="button" onClick={load}>โหลดอีกครั้ง</button>}</div>
    </>}
    {error&&<p role="alert" className="error-text">{error}</p>}
  </article>;
}
