import {PAYMENT_BANK_NAME,PAYMENT_BANK_ACCOUNT_DISPLAY} from "../../src/paymentRecipient.js";
import {PAYMENT_RECIPIENT_NAME} from "../../src/paymentSlip.js";

export const defaultPaymentChannel = {
  bank_name: PAYMENT_BANK_NAME,
  account_number: PAYMENT_BANK_ACCOUNT_DISPLAY,
  account_name: PAYMENT_RECIPIENT_NAME,
  qr_image: null,
  updated_at: null,
};

export function readPaymentQr(file) {
  if (!file || !["image/png", "image/jpeg", "image/webp"].includes(file.type)) throw new Error("กรุณาเลือกรูป PNG, JPG หรือ WebP");
  if (file.size > 500 * 1024) throw new Error("กรุณาใช้รูป QR Code ขนาดไม่เกิน 500 KB");
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("อ่านรูป QR Code ไม่สำเร็จ"));
    reader.onload = () => {
      const image = new Image();
      image.onload = () => resolve(reader.result);
      image.onerror = () => reject(new Error("เปิดรูป QR Code ไม่ได้ กรุณาเลือกภาพใหม่"));
      image.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export async function savePaymentQr(dataUrl) {
  const [header, encoded] = dataUrl.split(",");
  const mime = header.slice(5, header.indexOf(";"));
  const ext = {"image/jpeg":"jpg", "image/png":"png", "image/webp":"webp"}[mime];
  const file = new File([Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0))], "badminton-class-qr." + ext, {type:mime});
  if (navigator.canShare?.({files:[file]})) {
    await navigator.share({files:[file]});
    return;
  }
  const url = URL.createObjectURL(file);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = file.name;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
