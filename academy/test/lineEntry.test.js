import test from "node:test";
import assert from "node:assert/strict";
import { academyEntryParameters } from "../src/lineEntry.js";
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
