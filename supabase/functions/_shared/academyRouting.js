export const academyCommands = new Set(["ลงชื่อเรียน", "เปิดลงชื่อเรียน", "เปิดลงทะเบียนเรียน", "ลงทะเบียนเรียน", "ดูคลาส", "คลาสเรียน", "รายชื่อเรียนวันนี้", "ยกเลิกลงชื่อเรียน", "ชำระค่าเรียน", "แจ้งโอนค่าเรียน", "ยอดค่าเรียน", "เมนูเรียนแบด"]);
export function academyRoute(event, { clubGroupId, academyGroupIds = [] }) {
  const groupId = event.source?.groupId;
  // The existing club always wins, even if deployment settings are mistaken.
  if (groupId && groupId === clubGroupId) return false;
  if (event.type !== "message" || event.message?.type !== "text") return false;
  const text = String(event.message.text || "").normalize("NFC").trim().replace(/\s+/g, " ");
  if (groupId) return academyGroupIds.includes(groupId) && (academyCommands.has(text) || ["ลงชื่อ", "เปิดลงชื่อ", "ชำระเงิน", "แจ้งโอน", "ยอดค้าง", "รายชื่อ", "ช่วยเหลือ"].includes(text));
  return event.source?.type === "user" && academyCommands.has(text);
}
export function serviceMenu(liffId) {
  if (!/^\d+-[A-Za-z0-9]+$/.test(liffId || "")) return null;
  return {type:"flex",altText:"เลือกบริการ Headshot",contents:{type:"bubble",body:{type:"box",layout:"vertical",spacing:"md",contents:[{type:"text",text:"HEADSHOT",weight:"bold",color:"#0c7857"},{type:"text",text:"ต้องการใช้บริการไหน?",wrap:true,size:"lg"}]},footer:{type:"box",layout:"vertical",spacing:"sm",contents:[{type:"button",style:"primary",color:"#0c7857",action:{type:"uri",label:"ลงชื่อตีแบด",uri:`https://liff.line.me/${liffId}?latest=1`}},{type:"button",style:"secondary",action:{type:"uri",label:"Badminton Class",uri:`https://liff.line.me/${liffId}?app=academy`}}]}}};
}
