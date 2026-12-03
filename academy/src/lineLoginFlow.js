import { rememberAcademyLogin } from "./lineEntry.js";

export async function getAcademyLineTokens({liff,liffId,location,storage,pendingKey}){
  // init() may navigate or rewrite location to the shared club endpoint.
  // Capture Class navigation and mark the pending operation BEFORE calling it.
  const redirectUri=rememberAcademyLogin(storage,location.href);
  try{storage.setItem(pendingKey,"1");}catch{}
  try{await liff.init({liffId});}
  catch{try{storage.removeItem(pendingKey);}catch{}throw new Error("เปิด LINE Login ไม่สำเร็จ กรุณาปิดหน้านี้แล้วเปิดจากการ์ดเรียนใหม่");}
  if(!liff.isLoggedIn()){
    if(liff.isInClient?.()){
      try{storage.removeItem(pendingKey);}catch{}
      throw new Error("LINE ยังไม่พร้อมเข้าสู่ระบบ กรุณาปิดหน้านี้แล้วเปิดจากการ์ดเรียนใหม่");
    }
    try{liff.login({redirectUri});}
    catch{try{storage.removeItem(pendingKey);}catch{}throw new Error("เปิดหน้าเข้าสู่ระบบ LINE ไม่สำเร็จ กรุณาลองใหม่");}
    return null;
  }
  const idToken=liff.getIDToken();const lineAccessToken=liff.getAccessToken();
  try{storage.removeItem(pendingKey);}catch{}
  if(!idToken&&!lineAccessToken)throw new Error("กรุณาอนุญาตการเข้าสู่ระบบ LINE แล้วลองอีกครั้ง");
  return {idToken,lineAccessToken};
}
