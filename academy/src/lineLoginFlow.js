import { rememberAcademyLogin } from "./lineEntry.js";

export async function getAcademyLineTokens({liff,liffId,location,storage,pendingKey}){
  // init() may navigate or rewrite location to the shared club endpoint.
  // Capture Class navigation and mark the pending operation BEFORE calling it.
  const redirectUri=rememberAcademyLogin(storage,location.href);
  try{storage.setItem(pendingKey,"1");}catch{}
  await liff.init({liffId});
  if(!liff.isLoggedIn()){
    liff.login({redirectUri});return null;
  }
  const idToken=liff.getIDToken();const lineAccessToken=liff.getAccessToken();
  if(!idToken&&!lineAccessToken)throw new Error("กรุณาอนุญาตการเข้าสู่ระบบ LINE แล้วลองอีกครั้ง");
  try{storage.removeItem(pendingKey);}catch{}
  return {idToken,lineAccessToken};
}
