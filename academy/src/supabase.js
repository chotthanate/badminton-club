import { getAcademyLineTokens } from "./lineLoginFlow.js";
import { clearAcademyLogin } from "./lineEntry.js";
import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_ACADEMY_SUPABASE_URL;
const publishableKey = import.meta.env.VITE_ACADEMY_SUPABASE_PUBLISHABLE_KEY;

export const isAcademySupabaseConfigured = Boolean(url && publishableKey);
export const academySupabase = isAcademySupabaseConfigured
  ? createClient(url, publishableKey, {
      auth: { storageKey: "headshot-academy-auth", persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
    })
  : null;

export async function signInWithUsername(username, password) {
  if (!academySupabase) throw new Error("ยังไม่ได้เชื่อมต่อ Supabase ของ Academy");
  const { data, error } = await academySupabase.functions.invoke("academy-username-auth", {
    body: { action: "sign_in", username, password },
  });
  if (error || !data?.session) throw new Error(data?.error || "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง");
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
  const { data, error } = await academySupabase.functions.invoke("academy-line", { body: { action: "sign_in", ...tokens } });
  if (error || !data?.login?.token_hash) throw new Error(data?.error || "เข้าสู่ระบบ LINE ไม่สำเร็จ");
  const { data:verified, error:sessionError } = await academySupabase.auth.verifyOtp({token_hash:data.login.token_hash,type:"magiclink"});
  if (sessionError) throw new Error(sessionError.status===429 ? "มีการเข้าสู่ระบบพร้อมกันจำนวนมาก กรุณารอสักครู่แล้วลองใหม่" : "ยืนยันการเข้าสู่ระบบไม่สำเร็จ กรุณาลองอีกครั้ง");
  if (verified.user?.id !== data.login.user_id) { await academySupabase.auth.signOut({scope:"local"}); throw new Error("ข้อมูลบัญชีไม่ตรงกัน กรุณาเข้าสู่ระบบใหม่"); }
  clearAcademyLogin(window.sessionStorage);
  return { ok: true };
}

let pendingLink = null;
export function linkCurrentLineAccount() {
  if (!pendingLink) pendingLink = performLineLink().finally(() => { pendingLink = null; });
  return pendingLink;
}
async function performLineLink() {
  const tokens = await getLineIdToken("academy:line:link");
  if (!tokens) return { redirecting: true };
  const { data, error } = await academySupabase.functions.invoke("academy-line", { body: { action: "link", ...tokens } });
  if (error || !data?.ok) throw new Error(data?.error || "เชื่อม LINE ไม่สำเร็จ");
  clearAcademyLogin(window.sessionStorage);
  return data;
}
