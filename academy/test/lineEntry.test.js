import test from "node:test";
import assert from "node:assert/strict";
import { academyEntryParameters,academyReturnUrl,rememberAcademyLogin,resolveAcademyEntry,ACADEMY_LOGIN_INTENT } from "../src/lineEntry.js";
test("opt-in Academy LIFF navigation retains session but never copies authentication tokens",()=>{
 const params=academyEntryParameters('?liff.state='+encodeURIComponent('/?app=academy&session=lesson1&view=payments&id_token=private'));
 assert.equal(params.get('app'),'academy');assert.equal(params.get('session'),'lesson1');assert.equal(params.get('view'),'payments');assert.equal(params.has('id_token'),false);
 assert.equal(academyEntryParameters('?liff=signup').get('app'),null);
 assert.equal(academyEntryParameters('?app=tournament-live').get('app'),'tournament-live');
});
test('Academy card navigation wins over the legacy endpoint signup query',()=>{
 const params=academyEntryParameters('?app=signup&liff.state='+encodeURIComponent('/?app=academy&session=lesson1'));
 assert.equal(params.get('app'),'academy');assert.equal(params.get('session'),'lesson1');
});

const memory=()=>{const data=new Map();return {setItem:(k,v)=>data.set(k,v),getItem:(k)=>data.get(k)||null,removeItem:(k)=>data.delete(k)};};
test('nested and double encoded Class callback retains payment/class navigation',()=>{
 const state=encodeURIComponent(encodeURIComponent('/?app=academy&session=lesson-2&view=payments'));
 const params=academyEntryParameters('?liff.state='+encodeURIComponent(state));
 assert.equal(params.get('app'),'academy');assert.equal(params.get('view'),'payments');assert.equal(params.get('session'),'lesson-2');
});
test('Class login returns to explicit service URL without copying OAuth credentials',()=>{
 const url=new URL(academyReturnUrl('https://example.com/badminton-club/academy/?session=lesson&code=secret&state=secret#access_token=secret'));
 assert.equal(url.searchParams.get('app'),'academy');assert.equal(url.searchParams.get('session'),'lesson');
 assert.equal(url.searchParams.has('code'),false);assert.equal(url.searchParams.has('state'),false);assert.equal(url.hash,'');
});
test('only a fresh pending Class OAuth callback recovers Class when endpoint drops navigation',()=>{
 const storage=memory();rememberAcademyLogin(storage,'https://example.com/badminton-club/academy/?view=payments&session=lesson',1000);
 const callback='?app=signup&code=private&state=private';
 const params=resolveAcademyEntry(callback,'',storage,2000);
 assert.equal(params.get('app'),'academy');assert.equal(params.get('view'),'payments');assert.equal(params.get('session'),'lesson');
 assert.equal(storage.getItem(ACADEMY_LOGIN_INTENT).includes('private'),false);
 assert.notEqual(resolveAcademyEntry('?app=signup','',storage,2000).get('app'),'academy');
 assert.notEqual(resolveAcademyEntry(callback,'',storage,700000).get('app'),'academy');
 assert.notEqual(resolveAcademyEntry('?liff=payment&code=x&state=y','',storage,2000).get('app'),'academy');
 assert.notEqual(resolveAcademyEntry('?app=tournament-live&code=x&state=y','',storage,2000).get('app'),'academy');
 assert.doesNotThrow(()=>resolveAcademyEntry(callback,'',()=>{throw new Error('storage disabled');},2000));
});
