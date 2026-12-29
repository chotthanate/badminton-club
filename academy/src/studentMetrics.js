export function studentRecords(sessions,studentId){
 return sessions.flatMap((session)=>session.registrations.filter((r)=>r.participationRole!=="teacher"&&r.studentId===studentId).map((registration)=>{
  const minutes=(time)=>{const [h,m]=String(time || "00:00").split(":").map(Number);return h*60+m;};
  let duration=minutes(session.endTime)-minutes(session.startTime);if(duration<0)duration+=1440;
  return {...registration,session,hours:registration.attendance==='present'&&registration.status!=='cancelled'?Number(registration.attendedMinutes ?? duration)/60:0};
 })).sort((a,b)=>String(b.session.date).localeCompare(String(a.session.date)));
}
export function studentScores(sessions,studentId){
 return sessions.flatMap((session)=>(session.lessons || []).flatMap((lesson)=>(lesson.kpis || []).flatMap((kpi)=>Object.hasOwn(kpi.scores || {},studentId)&&kpi.scores[studentId]!==null&&kpi.scores[studentId]!==""?[{title:lesson.title,name:kpi.name,score:Number(kpi.scores[studentId]),maximum:Number(kpi.maximum),date:session.date}]:[]))).sort((a,b)=>a.date.localeCompare(b.date));
}
export function scoreProgress(scores){
 const groups=new Map();for(const item of scores){const key=`${item.title} · ${item.name}`;const list=groups.get(key)||[];list.push(item);groups.set(key,list);}
 return [...groups].map(([name,list])=>({name,count:list.length,first:100*list[0].score/list[0].maximum,last:100*list.at(-1).score/list.at(-1).maximum}));
}
export function fundWeeks(entries){
 const groups=new Map();for(const entry of entries){const date=new Date(entry.created_at);const local=new Date(date.toLocaleString('en-US',{timeZone:'Asia/Bangkok'}));const offset=(local.getDay()+6)%7;local.setDate(local.getDate()-offset);const week=`${local.getFullYear()}-${String(local.getMonth()+1).padStart(2,'0')}-${String(local.getDate()).padStart(2,'0')}`;const item=groups.get(week)||{week,tuition:0,students:new Set(),inflow:0,outflow:0};const amount=Number(entry.amount_satang);if(['tuition','tuition_reversal'].includes(entry.kind)){item.tuition+=amount;if(entry.invoice?.student_id)item.students.add(entry.invoice.student_id);}if(amount>0)item.inflow+=amount;else item.outflow-=amount;groups.set(week,item);}
 return [...groups.values()].sort((a,b)=>b.week.localeCompare(a.week));
}
