import test from "node:test";
import assert from "node:assert/strict";
import {getAcademyLineTokens} from "../src/lineLoginFlow.js";
import {resolveAcademyEntry,rememberAcademyLogin} from "../src/lineEntry.js";
function storage(){const values=new Map();return {setItem:(key,value)=>values.set(key,value),getItem:(key)=>values.get(key)||null,removeItem:(key)=>values.delete(key)};}
test('LINE init can rewrite the URL without changing the captured Class login destination',async()=>{
 const store=storage();const location={href:'https://example.com/badminton-club/academy/?view=payments&session=lesson'};let redirected;
 const liff={init:async()=>{assert.equal(store.getItem('academy:line:signin'),'1');location.href='https://example.com/badminton-club/?app=signup';},isLoggedIn:()=>false,login:({redirectUri})=>{redirected=new URL(redirectUri);}};
 assert.equal(await getAcademyLineTokens({liff,liffId:'123-Class',location,storage:store,pendingKey:'academy:line:signin'}),null);
 assert.equal(redirected.pathname,'/badminton-club/academy/');assert.equal(redirected.searchParams.get('app'),'academy');assert.equal(redirected.searchParams.get('view'),'payments');
 assert.equal(resolveAcademyEntry('?code=x&state=y','',store).get('app'),'academy');
});
test('already authenticated LINE callback resumes Class and hands raw credentials only to the caller',async()=>{
 const store=storage();rememberAcademyLogin(store,'https://example.com/badminton-club/academy/?view=payments');
 const location={href:'https://example.com/badminton-club/?code=secret&state=secret'};
 const liff={init:async()=>{},isLoggedIn:()=>true,getIDToken:()=>"private-token",getAccessToken:()=>null};
 const result=await getAcademyLineTokens({liff,liffId:'123-Class',location,storage:store,pendingKey:'academy:line:signin'});
 assert.equal(result.idToken,'private-token');assert.equal(store.getItem('academy:line:signin'),null);
 const params=resolveAcademyEntry('?code=x&state=y','',store);assert.equal(params.get('view'),'payments');
 assert.equal(store.getItem('academy:line:return').includes('secret'),false);assert.equal(store.getItem('academy:line:return').includes('private-token'),false);
});
