const dateLabel=(date)=>new Intl.DateTimeFormat("th-TH",{dateStyle:"long",timeZone:"Asia/Bangkok"}).format(new Date(`${date}T12:00:00+07:00`));
const timeLabel=(date)=>new Intl.DateTimeFormat("th-TH",{hour:"2-digit",minute:"2-digit",hour12:false,timeZone:"Asia/Bangkok"}).format(new Date(date));
export function academyClassCard(session,liffId) {
  if(!/^\d+-[A-Za-z0-9]+$/.test(liffId || "")) throw new Error("ยังไม่ได้ตั้งค่า LIFF ของ Academy");
  const url=new URL(`https://liff.line.me/${liffId}`);url.searchParams.set("app","academy");url.searchParams.set("session",session.id);
  const title=`ลงชื่อเรียนแบด · ${dateLabel(session.session_date)}`;
  return {type:"flex",altText:`${title}\n${session.venue}`,contents:{type:"bubble",body:{type:"box",layout:"vertical",spacing:"md",contents:[{type:"text",text:"HEADSHOT ACADEMY",color:"#0c7857",weight:"bold",size:"sm"},{type:"text",text:title,weight:"bold",wrap:true,size:"lg"},{type:"text",text:session.venue,wrap:true},{type:"text",text:`${timeLabel(session.starts_at)}–${timeLabel(session.ends_at)} น.`},{type:"text",text:`ค่าเรียน ${Number(session.service_fee_satang || 0)/100} บาท + ค่าสนามหารผู้มาเรียน`,wrap:true,size:"sm",color:"#68756c"}]},footer:{type:"box",layout:"vertical",contents:[{type:"button",style:"primary",color:"#0c7857",action:{type:"uri",label:"ลงชื่อ / ดูคลาสเรียน",uri:url.href}}]}}};
}
export function academyCommand(text) {
  const command=String(text || "").normalize("NFC").trim().replace(/\s+/g," ");
  if(["ลงชื่อเรียน","เปิดลงชื่อเรียน","เปิดลงทะเบียนเรียน","ลงทะเบียนเรียน","ดูคลาส","คลาสเรียน","รายชื่อเรียนวันนี้","ลงชื่อ","เปิดลงชื่อ","รายชื่อ"].includes(command)) return "classes";
  if(["ชำระค่าเรียน","แจ้งโอนค่าเรียน","ยอดค่าเรียน","ชำระเงิน","แจ้งโอน","ยอดค้าง"].includes(command)) return "payments";
  if(command==="ยกเลิกลงชื่อเรียน") return "cancel";
  if(["เมนูเรียนแบด","ช่วยเหลือ"].includes(command)) return "help";
  return null;
}

export function academyPaymentCard(liffId) {
  if(!/^\d+-[A-Za-z0-9]+$/.test(liffId || "")) throw new Error("ยังไม่ได้ตั้งค่า LINE");
  const url=new URL(`https://liff.line.me/${liffId}`);url.searchParams.set("app","academy");url.searchParams.set("view","payments");
  return {type:"flex",altText:"ชำระค่าเรียน Badminton Class",contents:{type:"bubble",body:{type:"box",layout:"vertical",spacing:"md",contents:[{type:"text",text:"BADMINTON CLASS",weight:"bold",color:"#0c7857"},{type:"text",text:"ชำระค่าเรียน",weight:"bold",size:"xl"},{type:"text",text:"เลือกผู้เรียน เลือกหลายรอบ หรือจ่ายแทนเพื่อน แล้วแนบสลิปได้ในหน้าเดียว",wrap:true}]},footer:{type:"box",layout:"vertical",contents:[{type:"button",style:"primary",color:"#0c7857",action:{type:"uri",label:"เลือกรอบ / แนบสลิป",uri:url.href}}]}}};
}
