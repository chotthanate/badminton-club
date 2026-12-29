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

// Demo replies are private, static and independent of the live class calendar.
export function academyDemoCard(event) {
  if (event.source?.type !== "user" || event.source.groupId || event.source.roomId ||
      event.type !== "message" || event.message?.type !== "text") return null;
  const text = String(event.message.text || "").trim();
  const actions = [
    ["ทดลองลงชื่อเรียน", "&session=session-2"],
    ["ทดลองชำระค่าเรียน", "&view=payments"],
    ["ทดลองเป็นแอดมิน", ""],
  ];
  const choices = text === "ทดลองเรียนแบด" ? actions : actions.filter(([label]) => label === text);
  if (!choices.length) return null;
  return {
    type: "flex", altText: "Badminton Class · " + text,
    contents: {
      type: "bubble",
      body: {type:"box",layout:"vertical",spacing:"md",contents:[
        {type:"text",text:"BADMINTON CLASS",color:"#0C7857",weight:"bold",size:"sm"},
        {type:"text",text:"โหมดทดลอง",weight:"bold",size:"xl"},
        {type:"text",text:"ข้อมูลตัวอย่างเท่านั้น ไม่ต้องโอนเงิน เปิดใหม่จะเริ่มต้นใหม่",wrap:true,size:"sm"},
      ]},
      footer: {type:"box",layout:"vertical",spacing:"sm",contents:choices.map(([label,suffix])=>({
        type:"button",style:"primary",color:"#0C7857",
        action:{type:"uri",label,uri:"https://chotthanate.github.io/badminton-club/academy/?demo=1"+suffix},
      }))},
    },
  };
}
