import { demo } from "./demoMode.js";
import { getAcademyLineTokens } from "./lineLoginFlow.js";
import { clearAcademyLogin } from "./lineEntry.js";
import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_ACADEMY_SUPABASE_URL;
const publishableKey = import.meta.env.VITE_ACADEMY_SUPABASE_PUBLISHABLE_KEY;

export const isAcademySupabaseConfigured = Boolean(url && publishableKey);
export const academySupabase = !demo.enabled && isAcademySupabaseConfigured
  ? createClient(url, publishableKey, {
      auth: { storageKey: "headshot-academy-auth", persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
    })
  : null;

export async function invokeAcademy(functionName,body,{authenticated=false}={}){
  if(!academySupabase)throw new Error("ยังไม่ได้เชื่อมต่อระบบ Badminton Class");
  let headers;
  if(authenticated){
    const {data,error}=await academySupabase.auth.getSession();
    if(error || !data.session?.access_token)throw new Error("เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่");
    headers={Authorization:`Bearer ${data.session.access_token}`};
  }
  const {data,error}=await academySupabase.functions.invoke(functionName,{body,headers});
  if(error){
    let detail;
    try{detail=(await error.context?.json())?.error;}catch{/* Non-JSON gateway response. */}
    if(error.context?.status===401 && authenticated)throw new Error("เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่");
    throw new Error(detail || "ติดต่อระบบไม่สำเร็จ กรุณาลองอีกครั้ง");
  }
  return data;
}

export async function signInWithUsername(username, password, expectedUserId) {
  if (!academySupabase) throw new Error("ยังไม่ได้เชื่อมต่อ Supabase ของ Academy");
  const { data, error } = await academySupabase.functions.invoke("academy-username-auth", {
    body: { action: "sign_in", username, password },
  });
  if (error || !data?.session) throw new Error(data?.error || "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง");
  if (expectedUserId && data.session.user?.id !== expectedUserId) {
    throw new Error("ข้อมูลบัญชีไม่ตรงกัน กรุณาเข้าสู่ระบบใหม่");
  }
  const { error: sessionError } = await academySupabase.auth.setSession(data.session);
  if (sessionError) throw sessionError;
  clearAcademyLogin(window.sessionStorage);
  return data;
}

async function getLineIdToken(pendingKey) {
  if (!academySupabase) throw new Error("ยังไม่ได้เชื่อมต่อระบบ Academy จริง");
  const liffId = import.meta.env.VITE_ACADEMY_LINE_LIFF_ID;
  if (!liffId || !window.liff) throw new Error("ยังไม่ได้ตั้งค่า LINE Login ของ Academy");
  return getAcademyLineTokens({liff:window.liff,liffId,location:window.location,storage:window.sessionStorage,pendingKey});
}

let pendingSignIn = null;
export function signInWithLine() {
  if (!pendingSignIn) pendingSignIn = performLineSignIn().finally(() => { pendingSignIn = null; });
  return pendingSignIn;
}
async function performLineSignIn() {
  const tokens = await getLineIdToken("academy:line:signin");
  if (!tokens) return { redirecting: true };
  const data=await invokeAcademy("academy-line",{action:"sign_in",...tokens});
  if (!data?.login?.token_hash) throw new Error(data?.error || "เข้าสู่ระบบ LINE ไม่สำเร็จ");
  await acceptLineSession(data.login);
  try{localStorage.removeItem("academy:line:signed-out");}catch{}
  clearAcademyLogin(window.sessionStorage);
  return { ok:true };
}

async function acceptLineSession(login){
  const {data,error}=await academySupabase.auth.verifyOtp({token_hash:login.token_hash,type:"magiclink"});
  if(error)throw new Error(error.status===429?"มีการเข้าสู่ระบบพร้อมกันจำนวนมาก กรุณารอสักครู่แล้วลองใหม่":"ยืนยันการเข้าสู่ระบบไม่สำเร็จ กรุณาลองอีกครั้ง");
  if(data.user?.id!==login.user_id){
    await academySupabase.auth.signOut({scope:"local"});
    throw new Error("ข้อมูลบัญชีไม่ตรงกัน กรุณาเข้าสู่ระบบใหม่");
  }
}

let pendingResume;
export function resumeLinkedLineAccount(){
  pendingResume ??= resumeLineSession().finally(()=>{pendingResume=null;});
  return pendingResume;
}

async function resumeLineSession(){
  const liff=window.liff;
  const liffId=import.meta.env.VITE_ACADEMY_LINE_LIFF_ID;
  if(!liff || !liffId || !academySupabase)return false;
  try{
    if(localStorage.getItem("academy:line:signed-out") || sessionStorage.getItem("academy:line:signin"))return false;
  }catch{return false;}
  await liff.init({liffId});
  if(!liff.isLoggedIn())return false;
  const idToken=liff.getIDToken(), lineAccessToken=liff.getAccessToken();
  if(!idToken && !lineAccessToken)return false;
  const result=await invokeAcademy("academy-line",{action:"resume",idToken,lineAccessToken});
  if(!result?.login?.token_hash)return false;
  await acceptLineSession(result.login);
  return true;
}

export async function signOutAcademy(){
  try{localStorage.setItem("academy:line:signed-out","1");}catch{}
  const {error}=await academySupabase.auth.signOut({scope:"local"});
  if(error)throw error;
}

let pendingLink = null;
export function linkCurrentLineAccount() {
  if (!pendingLink) pendingLink = performLineLink().finally(() => { pendingLink = null; });
  return pendingLink;
}
async function performLineLink() {
  const tokens = await getLineIdToken("academy:line:link");
  if (!tokens) return { redirecting: true };
  const data=await invokeAcademy("academy-line",{action:"link",...tokens},{authenticated:true});
  if (!data?.ok) throw new Error(data?.error || "เชื่อม LINE ไม่สำเร็จ");
  clearAcademyLogin(window.sessionStorage);
  return data;
}
