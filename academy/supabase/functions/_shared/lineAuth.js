export async function verifyLineIdentity(idToken, channelId, fetcher = fetch, accessToken = "") {
  if(idToken){
    try{return await verifyIdToken(idToken,channelId,fetcher);}
    catch(error){if(!accessToken)throw error;}
  }
  if (accessToken && channelId) {
    const verify = new URL("https://api.line.me/oauth2/v2.1/verify"); verify.searchParams.set("access_token", accessToken);
    const result = await fetcher(verify.href, { signal:AbortSignal.timeout(5000) });
    if (!result.ok) throw new Error("ยืนยันบัญชี LINE ไม่สำเร็จ");
    const token = await result.json();
    if (String(token.client_id) !== String(channelId) || !Number.isFinite(Number(token.expires_in)) || Number(token.expires_in) <= 0) throw new Error("บัญชี LINE ไม่ตรงกับแอปหรือหมดอายุ");
    const response = await fetcher("https://api.line.me/v2/profile", { headers:{Authorization:`Bearer ${accessToken}`}, signal:AbortSignal.timeout(5000) });
    if (!response.ok) throw new Error("อ่านบัญชี LINE ไม่สำเร็จ");
    const profile = await response.json();
    if (!/^U[a-f0-9]{32}$/.test(profile.userId || "")) throw new Error("บัญชี LINE ไม่ถูกต้อง");
    return {lineUserId:profile.userId,displayName:String(profile.displayName || "นักเรียน").slice(0,100)};
  }
  throw new Error("ไม่ได้รับข้อมูลยืนยันตัวตน LINE กรุณาเปิดจากการ์ดเรียนใหม่");
}
async function verifyIdToken(idToken,channelId,fetcher){
  if (!channelId) throw new Error("ยังไม่ได้ตั้งค่า LINE Login หรือไม่ได้รับข้อมูลยืนยันตัวตน");
  const response = await fetcher("https://api.line.me/oauth2/v2.1/verify", { method:"POST", headers:{"Content-Type":"application/x-www-form-urlencoded"}, body:new URLSearchParams({id_token:idToken,client_id:channelId}), signal:AbortSignal.timeout(5000) });
  if (!response.ok) throw new Error("ยืนยันบัญชี LINE ไม่สำเร็จ กรุณาเข้าสู่ระบบใหม่");
  const claims = await response.json();
  if (claims.iss !== "https://access.line.me" || String(claims.aud) !== String(channelId) || !/^U[a-f0-9]{32}$/.test(claims.sub || "") || (!Number.isFinite(Number(claims.exp)) || Number(claims.exp)*1000 <= Date.now())) throw new Error("ข้อมูลยืนยันตัวตน LINE ไม่ถูกต้องหรือหมดอายุ");
  return {lineUserId:claims.sub,displayName:String(claims.name || "นักเรียน").slice(0,100)};
}

export async function lineSignIn(admin, identity, { allowCreate = true } = {}) {
  const {data:account,error:lookupError}=await admin.from("academy_line_accounts").select("user_id").eq("line_user_id",identity.lineUserId).maybeSingle();
  if(lookupError) throw new Error("อ่านบัญชีนักเรียนไม่สำเร็จ");
  let userId=account?.user_id;
  if(!userId && !allowCreate) return null;
  if(!userId) {
    const username=`line_${identity.lineUserId.slice(1)}`;
    const email=`${username}@academy.invalid`;
    const {data,error}=await admin.auth.admin.createUser({email,email_confirm:true,app_metadata:{academy_role:"student"}});
    if(error || !data?.user) throw new Error("สร้างบัญชีไม่สำเร็จ กรุณาลองเข้าสู่ระบบอีกครั้ง หากมีบัญชีเดิมให้เข้าสู่ระบบเดิมแล้วเชื่อม LINE");
    userId=data.user.id;
    try {
      const profile=await admin.from("academy_profiles").insert({user_id:userId,username,internal_email:email,display_name:identity.displayName,role:"student"});
      if(profile.error) throw profile.error;
      const link=await admin.from("academy_line_accounts").insert({user_id:userId,line_user_id:identity.lineUserId});
      if(link.error) throw link.error;
    } catch {
      // Only roll back the newly created identity, never a pre-existing account.
      await admin.auth.admin.deleteUser(userId);
      throw new Error("ลงทะเบียนไม่สำเร็จ กรุณาลองอีกครั้ง");
    }
  }
  const {data:profile,error:profileError}=await admin.from("academy_profiles").select("user_id,internal_email,active").eq("user_id",userId).single();
  if(profileError || !profile?.active) throw new Error("บัญชีนี้ยังไม่พร้อมใช้งาน กรุณาติดต่อแอดมิน");
  const {data:link,error:linkError}=await admin.auth.admin.generateLink({type:"magiclink",email:profile.internal_email});
  if(linkError || link?.user?.id !== userId || link?.properties?.verification_type !== "magiclink" || !link?.properties?.hashed_token) throw new Error("สร้างการเข้าสู่ระบบไม่สำเร็จ");
  // Exchange this one-use credential from the browser, so Auth rate limits use
  // the student's connection rather than one shared Edge Function IP.
  return {token_hash:link.properties.hashed_token,user_id:userId};
}
