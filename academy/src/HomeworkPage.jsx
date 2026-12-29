import React,{useState} from "react";
import {skillLabel,SKILL_LEVELS} from "../../src/skillLevels.js";

function GroupCheck({ids,selected,setSelected,children}){
  const count=ids.filter(id=>selected.includes(id)).length;
  return <label className="group-check">
    <input type="checkbox" checked={count===ids.length} ref={el=>{if(el)el.indeterminate=count>0&&count<ids.length;}}
      onChange={e=>setSelected(e.target.checked?[...new Set([...selected,...ids])]:selected.filter(id=>!ids.includes(id)))}/>
    {children} · {count}/{ids.length}
  </label>;
}

export default function HomeworkPage({session,profiles,feedback,user,repository,reload,notify,Modal}){
  const [text,setText]=useState("");
  const [choosing,setChoosing]=useState(false);
  const [selected,setSelected]=useState([]);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const roster=session.registrations.filter(r=>r.status==="registered"&&r.participationRole!=="teacher");
  const groups=new Map();
  for(const r of roster){
    const level=profiles.find(p=>p.id===r.studentId)?.skillLevel || "";
    if(!groups.has(level))groups.set(level,[]);
    groups.get(level).push(r);
  }
  const tasks=new Map();
  for(const item of feedback.filter(f=>f.session_id===session.id && f.improvements).reverse()){
    const key=item.assignment_id || item.id;
    if(!tasks.has(key))tasks.set(key,[]);
    tasks.get(key).push(item);
  }
  async function assign(){
    if(busy||!selected.length||!text.trim())return;
    setBusy(true);setError("");
    try{
      await repository.assignHomework(session.id,text.trim(),selected,user.id);
      setChoosing(false);setText("");setSelected([]);
      notify(await reload()?"มอบหมายการบ้านแล้ว":"บันทึกแล้ว แต่โหลดการบ้านล่าสุดไม่ได้");
    }catch(e){setError(e.message);}
    finally{setBusy(false);}
  }
  return <section className="page">
    <article className="card assignment">
      <h2>การบ้านที่ {tasks.size+1}</h2>
      <textarea aria-label="รายละเอียดการบ้าน" placeholder="ระบุสิ่งที่ต้องฝึก" rows={4} value={text} onChange={e=>setText(e.target.value)}/>
      <button className="primary full" disabled={!roster.length||!text.trim()||busy} onClick={()=>{setError("");setChoosing(true);}}>เลือกผู้รับการบ้าน</button>
      {!roster.length&&<small>ยังไม่มีนักเรียนลงชื่อในคลาสนี้</small>}
    </article>
    {[...tasks].reverse().map(([key,rows],i)=><details key={key} className="library-item">
      <summary>การบ้านที่ {tasks.size-i} · ฝึกแล้ว {rows.filter(r=>r.homework_completed).length}/{rows.length} คน
        <p>{rows[0].improvements}</p></summary>
      {rows.map(row=><p key={row.id}>{profiles.find(p=>p.id===row.student_id)?.displayName || "นักเรียน"} · {row.homework_completed?"ฝึกแล้ว":"รอฝึก"}</p>)}
    </details>)}
    {choosing&&<Modal title="เลือกผู้รับการบ้าน" eyebrow={session.date} onClose={()=>!busy&&setChoosing(false)}>
      <fieldset disabled={busy} className="recipient-list">
        <GroupCheck ids={roster.map(r=>r.studentId)} selected={selected} setSelected={setSelected}>เลือกทุกคน</GroupCheck>
        <div className="recipient-scroll">
          {[...groups].sort(([a],[b])=>SKILL_LEVELS.indexOf(a)-SKILL_LEVELS.indexOf(b)).map(([level,people])=>
            <section key={level}>
              <GroupCheck ids={people.map(r=>r.studentId)} selected={selected} setSelected={setSelected}>เลือกทั้งกลุ่ม {skillLabel(level)}</GroupCheck>
              <div className="check-grid">{people.map(({studentId:id,name})=><label key={id}>
                <input type="checkbox" checked={selected.includes(id)} onChange={e=>setSelected(e.target.checked?[...selected,id]:selected.filter(x=>x!==id))}/>{name}
              </label>)}</div>
            </section>)}
        </div>
        {error&&<p className="error-text" role="alert">{error}</p>}
        <button className="primary full" disabled={!selected.length||busy} onClick={assign}>{busy?"กำลังบันทึก…":"มอบหมาย "+selected.length+" คน"}</button>
      </fieldset>
    </Modal>}
  </section>;
}
