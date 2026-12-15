import test from "node:test";
import assert from "node:assert/strict";
import { verifyLineIdentity, lineSignIn } from "../supabase/functions/_shared/lineAuth.js";
import { academyClassCard, academyCommand } from "../supabase/functions/_shared/classCard.js";
const identity={lineUserId:`U${"a".repeat(32)}`,displayName:"นักเรียน"};
const claims={iss:"https://access.line.me",sub:identity.lineUserId,aud:"123",exp:Math.floor(Date.now()/1000)+60,name:identity.displayName};
test("LINE tokens are verified by LINE and require the configured audience, issuer and expiry",async()=>{
 assert.deepEqual(await verifyLineIdentity("token","123",async(url,options)=>{assert.equal(url,"https://api.line.me/oauth2/v2.1/verify");assert.equal(options.body.get("client_id"),"123");return {ok:true,json:async()=>claims};}),identity);
 for(const change of [{aud:"other"},{exp:0},{exp:undefined},{iss:"fake"},{sub:"fake"}]) await assert.rejects(verifyLineIdentity("token","123",async()=>({ok:true,json:async()=>({...claims,...change})})));
 await assert.rejects(verifyLineIdentity("token","123",async()=>({ok:false})));
});
function mock({existing=true,active=true,insertError=false,wrongUser=false}={}){
 const writes=[];const calls=[];
 const admin={from(table){const query={select(){return query;},eq(){return query;},async maybeSingle(){return {data:existing?{user_id:"student"}:null};},async single(){return {data:{user_id:"student",internal_email:"line@academy.invalid",active}};},async insert(row){writes.push({table,row});return {error:insertError?new Error("offline"):null};}};return query;},auth:{admin:{async createUser(input){calls.push(["create",input]);return {data:{user:{id:"student"}}};},async deleteUser(id){calls.push(["delete",id]);},async generateLink(input){calls.push(["link",input]);return {data:{user:{id:wrongUser?"other":"student"},properties:{verification_type:"magiclink",hashed_token:"hash"}}};}},async verifyOtp(input){calls.push(["otp",input]);return {data:{user:{id:"student"},session:{access_token:"access",refresh_token:"refresh"}}};}}};
 return {admin,writes,calls};
}
test("returning LINE users keep one identity and receive only their one-use login token",async()=>{
 const m=mock();assert.deepEqual(await lineSignIn(m.admin,identity),{token_hash:"hash",user_id:"student"});assert.equal(m.writes.length,0);assert.equal(m.calls.some(([name])=>name==="create"),false);
 assert.equal(m.calls.some(([name])=>name==="otp"),false);
});
test("new LINE users can only provision students; failed setup rolls back only the new account",async()=>{
 const m=mock({existing:false});await lineSignIn(m.admin,identity);
 assert.equal(m.writes.find((w)=>w.table==="academy_profiles").row.role,"student");
 assert.equal(m.calls.find(([name])=>name==="create")[1].app_metadata.academy_role,"student");
 const failed=mock({existing:false,insertError:true});await assert.rejects(lineSignIn(failed.admin,identity));assert.ok(failed.calls.some(([name,id])=>name==="delete"&&id==="student"));
});
test("inactive accounts and unexpected generated identities cannot log in",async()=>{
 for(const input of [{active:false},{wrongUser:true}]) {const m=mock(input);await assert.rejects(lineSignIn(m.admin,identity));assert.equal(m.calls.some(([name])=>name==="otp"),false);assert.equal(m.calls.some(([name])=>name==="delete"),false);}
});
test("class cards use Academy LIFF, the exact session and Bangkok times",()=>{
 const card=academyClassCard({id:"session-1",session_date:"2026-12-03",starts_at:"2026-12-03T14:00:00Z",ends_at:"2026-12-03T16:00:00Z",venue:"สนามใหม่",service_fee_satang:5000},"123-Academy");
 assert.match(JSON.stringify(card),/21:00–23:00/);assert.match(JSON.stringify(card),/session=session-1/);assert.match(JSON.stringify(card),/liff.line.me\/123-Academy/);
 assert.throws(()=>academyClassCard({},""));
 assert.equal(academyCommand("คุยกันทั่วไป"),null);assert.equal(academyCommand("ชำระค่าเรียน"),"payments");assert.equal(academyCommand("ยกเลิกลงชื่อเรียน"),"cancel");
});

test("legacy LIFF profile tokens are accepted only after checking channel and expiry",async()=>{
 const calls=[];
 const fetcher=async(url)=>{calls.push(url);return {ok:true,json:async()=>calls.length===1?{client_id:"123",expires_in:60}:{userId:identity.lineUserId,displayName:identity.displayName}};};
 assert.deepEqual(await verifyLineIdentity("","123",fetcher,"access"),identity);
 assert.equal(calls.length,2);
 await assert.rejects(verifyLineIdentity("","123",async()=>({ok:true,json:async()=>({client_id:"attacker",expires_in:60})}),"access"));
});

test("an expired LINE ID token can recover with a separately verified access token",async()=>{
 const fetcher=async(url,options)=>{
  if(options.method==="POST")return {ok:false};
  if(url.includes("/verify"))return {ok:true,json:async()=>({client_id:"123",expires_in:60})};
  return {ok:true,json:async()=>({userId:identity.lineUserId,displayName:identity.displayName})};
 };
 assert.deepEqual(await verifyLineIdentity("expired","123",fetcher,"access"),identity);
 await assert.rejects(verifyLineIdentity("expired","different-channel",fetcher,"access"));
});

test("silent LINE resume uses a verified linked account and never provisions a new account",async()=>{
 const linked=mock();
 assert.equal((await lineSignIn(linked.admin,identity,{allowCreate:false})).user_id,"student");
 const unlinked=mock({existing:false});
 assert.equal(await lineSignIn(unlinked.admin,identity,{allowCreate:false}),null);
 assert.deepEqual(unlinked.calls,[]);
 assert.deepEqual(unlinked.writes,[]);
});
