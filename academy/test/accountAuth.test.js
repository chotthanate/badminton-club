import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {transform} from 'esbuild';
import {classAuthPassword} from '../supabase/functions/_shared/accountPassword.js';
const secret='isolated-test-secret-'.repeat(3);
async function handler(profile,metadata={}){
 const source=(await readFile(new URL('../supabase/functions/academy-username-auth/index.ts',import.meta.url),'utf8')).replace(/^import .*;\s*$/gm,'');
 const {code}=await transform(source,{loader:'ts',format:'cjs'});let serve;const attempts=[];
 const query={select(){return this;},ilike(){return this;},eq(){return this;},maybeSingle:async()=>({data:profile})};
 const admin={from:()=>query,auth:{admin:{getUserById:async()=>({data:{user:{id:'student',app_metadata:metadata}}})}}};
 const auth={auth:{signInWithPassword:async(input)=>{attempts.push(input);return {data:{session:{access_token:'local-mock-session'}}};}}};
 const env={SUPABASE_URL:'https://example.invalid',SUPABASE_SERVICE_ROLE_KEY:'server-only',SUPABASE_ANON_KEY:'public-key',ACADEMY_PASSWORD_PEPPER:secret};
 new Function('createClient','Deno','classAuthPassword',code)((url,key)=>key==='server-only'?admin:auth,{env:{get:(key)=>env[key]},serve:(fn)=>{serve=fn;}},classAuthPassword);
 return {login:async(password)=>serve(new Request('https://example.invalid',{method:'POST',body:JSON.stringify({action:'sign_in',username:'student',password})})),attempts};
}
test('legacy club owner login sends the existing password unchanged, including long passwords',async()=>{
 const fixture=await handler({user_id:'owner',internal_email:'owner@example.com'});const password='a'.repeat(80);
 assert.equal((await fixture.login(password)).status,200);assert.equal(fixture.attempts[0].password,password);
});
test('legacy Class account login remains native until its owner chooses a new password',async()=>{
 const fixture=await handler({user_id:'student',internal_email:'student@academy.invalid'});
 assert.equal((await fixture.login('old-password')).status,200);assert.equal(fixture.attempts[0].password,'old-password');
});
test('new Class four-character password is transformed server-side before platform login',async()=>{
 const fixture=await handler({user_id:'student',internal_email:'student@academy.invalid'},{academy_password_version:1});
 assert.equal((await fixture.login('1234')).status,200);
 assert.equal(fixture.attempts[0].password,await classAuthPassword('1234','student@academy.invalid',secret));
 assert.notEqual(fixture.attempts[0].password,'1234');
});
test('unknown account and under-four-character passwords never reach platform login',async()=>{
 const fixture=await handler(null);assert.equal((await fixture.login('1234')).status,401);assert.equal((await fixture.login('123')).status,400);assert.equal(fixture.attempts.length,0);
});
