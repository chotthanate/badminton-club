// This recipient is used for recognizing Class slips. Transfer instructions
// come from the separately configured payment channel.
export const classSlipRecipient = {
  account_name: "โชติธเนศน์ สุนทรนิธินันท์",
  account_number: "409 071587 1",
};

const recipientHeading = /^(?:บัญชีผู้รับ(?:เงิน)?|ชื่อผู้รับ(?:เงิน)?|ผู้รับ(?:เงิน)?|โอนไปยัง|ไปยัง|recipient|receiver|transferred to|to)(?=\s|[:：]|$|นาย|นาง|คุณ)[:：\s]*/i;
const sectionBoundary = /^(?:ผู้โอน|บัญชีผู้โอน|โอนจาก|จาก|sender|from|จำนวนเงิน|ยอดโอน|amount|ค่าธรรมเนียม|fee|เลขที่รายการ|รหัสอ้างอิง|reference)(?=\s|[:：]|$)/i;
const accountHeading = /^(?:เลข(?:ที่)?บัญชี|หมายเลขบัญชี|account(?: number| no\.?)?)[:：\s]*/i;

function normalizedName(value) {
  return String(value ?? "").normalize("NFKC").toLowerCase().replace(/[^ก-๙a-z]/g, "");
}

function normalizedAccount(value) {
  return String(value ?? "").normalize("NFKC").replace(/[๐-๙]/g,(digit)=>String(digit.charCodeAt(0)-3664)).replace(/\D/g,"");
}

function recipientSections(text) {
  const lines=String(text ?? "").normalize("NFKC").split(/\r?\n/).map((line)=>line.trim()).filter(Boolean);
  return lines.flatMap((line,index)=>{
    if(!recipientHeading.test(line))return [];
    const section=[line.replace(recipientHeading,"")];
    for(const following of lines.slice(index+1,index+5)){
      if(sectionBoundary.test(following) || recipientHeading.test(following))break;
      section.push(following);
    }
    return [section];
  });
}

function readAccount(line) {
  const raw=line.replace(accountHeading,"").replace(/[๐-๙]/g,(digit)=>String(digit.charCodeAt(0)-3664));
  if(!/^[\dxX*•][\dxX*•\s-]*$/.test(raw))return null;
  const pattern=raw.replace(/[\s-]/g,"");
  return pattern.length>=6 && pattern.length<=18?pattern:null;
}

export function checkClassSlipRecipient(text, recipients) {
  let nameOnly=false;
  let mismatch=false;
  for(const lines of recipientSections(text)){
    const name=normalizedName(lines.join(" "));
    const accounts=lines.map(readAccount).filter(Boolean);
    for(const recipient of recipients){
      const expectedName=normalizedName(recipient.account_name);
      if(expectedName.length<5 || !name.includes(expectedName))continue;
      const expectedAccount=normalizedAccount(recipient.account_number);
      if(accounts.some((number)=>number===expectedAccount))return "match";
      // A masked account only supports a name match. An explicit conflict
      // still requires review even when the name was recognized.
      const conflicting=accounts.some((number)=>{
        if(number.length!==expectedAccount.length)return /^\d+$/.test(number);
        return Array.from(number).some((char,index)=>/\d/.test(char) && char!==expectedAccount[index]);
      });
      if(conflicting)mismatch=true;
      else nameOnly=true;
    }
  }
  return mismatch?"mismatch":nameOnly?"name_only":"unclear";
}

export const classSlipRecipientLabel = {
  match: "อ่านชื่อและเลขบัญชีผู้รับตรงกัน",
  name_only: "อ่านชื่อผู้รับได้ กรุณาตรวจเลขบัญชีจากภาพสลิป",
  mismatch: "เลขบัญชีที่อ่านได้ไม่ตรง กรุณาตรวจภาพสลิป",
  unclear: "อ่านข้อมูลผู้รับไม่ชัด แอดมินจะตรวจจากภาพสลิป",
};
