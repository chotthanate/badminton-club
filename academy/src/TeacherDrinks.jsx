import React, {useRef,useState} from "react";
import {formatBaht} from "./billing.js";

export default function TeacherDrinks({session,teachers,products,onAdd}){
  const [teacher,setTeacher]=useState("");
  const [product,setProduct]=useState("");
  const [quantity,setQuantity]=useState(1);
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const saving=useRef(false);
  async function submit(event){
    event.preventDefault();
    if(saving.current)return;
    saving.current=true;setBusy(true);setError("");
    try{
      await onAdd(teacher,product,Number(quantity));
      setQuantity(1);
    }catch(caught){setError(caught.message);}
    finally{saving.current=false;setBusy(false);}
  }
  return <article className="card registration-form">
    <h2>ค่าน้ำและขนมของครู</h2>
    <p>หารเฉพาะนักเรียนที่มาเรียนในคลาสนี้</p>
    {teachers.length && products.length ? <form className="registration-form" onSubmit={submit}>
      <label>ผู้สอน<select required value={teacher} onChange={(event)=>setTeacher(event.target.value)}>
        <option value="">เลือกผู้สอน</option>{teachers.map((item)=><option key={item.id} value={item.id}>{item.displayName}</option>)}
      </select></label>
      <label>รายการ<select required value={product} onChange={(event)=>setProduct(event.target.value)}>
        <option value="">เลือกรายการ</option>{products.map((item)=><option key={item.id} value={item.id}>{item.name} · {formatBaht(item.priceSatang)}</option>)}
      </select></label>
      <label>จำนวน<input required type="number" min="1" max="100" value={quantity} onChange={(event)=>setQuantity(event.target.value)}/></label>
      <button className="primary" disabled={busy}>{busy?"กำลังบันทึก…":"เพิ่มค่าน้ำครู"}</button>
    </form> : <p>{teachers.length?"เพิ่มรายการสินค้าก่อน":"เพิ่มสิทธิผู้สอนในตั้งค่าบัญชีผู้ใช้ก่อน"}</p>}
    {error && <p className="error-text" role="alert">{error}</p>}
    <div className="purchase-history">{(session.teacherDrinks||[]).map((item)=><span key={item.id}>{item.teacher_name} · {item.product_name} × {item.quantity} <strong>{formatBaht(Number(item.unit_price_satang)*item.quantity)}</strong></span>)}</div>
  </article>;
}
