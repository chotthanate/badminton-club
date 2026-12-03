export const MAX_SLIP_BYTES = 1024 * 1024;
export async function prepareSlipFile(file) {
  if (!file || !["image/jpeg","image/png","image/webp"].includes(file.type)) throw new Error("กรุณาใช้สลิป JPG, PNG หรือ WebP");
  if (file.size <= MAX_SLIP_BYTES) return file;
  if (file.size > 20 * 1024 * 1024) throw new Error("รูปสลิปใหญ่เกิน 20 MB กรุณาเลือกรูปที่เล็กลง");
  let bitmap;
  try { bitmap = await createImageBitmap(file); }
  catch { throw new Error("อ่านรูปสลิปไม่ได้ กรุณาเลือกภาพใหม่"); }
  try {
    for (const edge of [1600,1200,900]) {
      const scale = Math.min(1, edge / Math.max(bitmap.width,bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
      const context=canvas.getContext("2d");
      if(!context)throw new Error("เครื่องนี้ย่อรูปไม่ได้ กรุณาใช้รูปไม่เกิน 1 MB");
      context.fillStyle="#fff";context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(bitmap,0,0,canvas.width,canvas.height);
      const blob=await new Promise((resolve)=>canvas.toBlob(resolve,"image/jpeg",0.85));
      if(blob && blob.size<=MAX_SLIP_BYTES)return new File([blob],"slip.jpg",{type:"image/jpeg"});
    }
    throw new Error("ย่อสลิปไม่ได้ กรุณาใช้รูปไม่เกิน 1 MB");
  }finally{bitmap.close();}
}
