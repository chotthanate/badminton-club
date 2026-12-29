import React, {useEffect, useState} from "react";
import {Camera, UserRound} from "lucide-react";

// Re-encode a square crop, stripping original file metadata before upload.
async function thumbnail(file) {
  if (!/^image\/(jpeg|png|webp)$/i.test(file.type) || file.size > 12 * 1024 * 1024)
    throw new Error("เลือกรูป JPG, PNG หรือ WebP ไม่เกิน 12 MB");
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const w = image.naturalWidth, h = image.naturalHeight, side = Math.min(w,h);
    const canvas = document.createElement("canvas");
    for (const size of [192,160,128,96]) {
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "white";
      ctx.fillRect(0,0,size,size);
      ctx.drawImage(image,(w-side)/2,(h-side)/2,side,side,0,0,size,size);
      for (const quality of [0.84,0.68,0.52]) {
        const jpeg = canvas.toDataURL("image/jpeg",quality).split(",")[1];
        if (jpeg && jpeg.length <= 16384) return jpeg;
      }
    }
    throw new Error("ย่อภาพไม่ได้ กรุณาเลือกรูปอื่น");
  } finally { URL.revokeObjectURL(url); }
}

export default function ProfilePhoto({student,repository,editable}) {
  const [photo,setPhoto] = useState(null);
  const [busy,setBusy] = useState(true);
  const [error,setError] = useState("");
  useEffect(()=>{
    let active=true;
    repository.getPhoto(student.id).then(value=>{if(active)setPhoto(value);})
      .catch(()=>{if(active)setError("โหลดรูปไม่ได้");})
      .finally(()=>{if(active)setBusy(false);});
    return ()=>{active=false;};
  },[repository,student.id]);
  async function change(file) {
    if(busy || (!file && !window.confirm("ลบรูปโปรไฟล์นี้หรือไม่?"))) return;
    setBusy(true);
    setError("");
    try {
      const jpeg=file ? await thumbnail(file) : null;
      await repository.savePhoto(student.id,jpeg);
      setPhoto(jpeg);
    } catch(err) {
      setError(err.message?.startsWith("เลือกรูป") ? err.message : "บันทึกรูปไม่ได้ ลองใหม่อีกครั้ง");
    } finally {setBusy(false);}
  }
  const preview=photo ? <img src={"data:image/jpeg;base64,"+photo} alt="รูปโปรไฟล์"/> : <UserRound size={30}/>;
  return <div className="profile-photo">
    {editable ? <label className="photo-pick">{preview}<Camera size={17}/>
      <input aria-label="เลือกรูปโปรไฟล์" disabled={busy} type="file" accept="image/jpeg,image/png,image/webp"
        onChange={event=>{const file=event.target.files?.[0];event.target.value="";if(file)void change(file);}}/>
    </label> : <div className="photo-pick">{preview}</div>}
    {busy ? <small>กำลังโหลด</small> : editable && photo && <button type="button" onClick={()=>change(null)}>ลบรูป</button>}
    {error && <small role="alert">{error}</small>}
  </div>;
}
