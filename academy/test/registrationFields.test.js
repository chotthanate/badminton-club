import test from 'node:test';
import assert from 'node:assert/strict';
import {ageAtBirthday,initialRegistration} from '../src/registrationFields.js';
import {classAuthPassword} from '../supabase/functions/_shared/accountPassword.js';
test('birthdays calculate age before/on birthday and reject invalid or future dates',()=>{
 assert.equal(ageAtBirthday('2000-12-05','2026-12-04'),25);
 assert.equal(ageAtBirthday('2000-12-04','2026-12-04'),26);
 assert.equal(ageAtBirthday('2026-12-05','2026-12-04'),null);
 assert.equal(ageAtBirthday('2001-02-29','2026-12-04'),null);
 assert.equal(ageAtBirthday('2000-02-29','2026-12-04'),26);
 assert.equal(ageAtBirthday('','2026-12-04'),null);
});
test('registration has no credentials and preserves existing optional contact details',()=>{
 const value=initialRegistration({displayName:'Name',username:'secret_login'},{full_name:'Original Name',blood_group:'อื่นๆ',blood_group_other:'AB Rh-',emergency_phone_2:'0899999999',emergency_relationship_2:'เพื่อน'});
 assert.equal('username' in value,false);assert.equal('password' in value,false);
 assert.equal(value.fullName,'Original Name');assert.equal(value.bloodGroupOther,'AB Rh-');assert.equal(value.emergencyPhone2,'0899999999');
});
test('four-character Class password derives a versioned credential bound to account and secret',async()=>{
 const secret='local-test-key-only-'.repeat(3);const password='1234';
 const credential=await classAuthPassword(password,'one@academy.invalid',secret);
 assert.equal(credential,await classAuthPassword(password,'one@academy.invalid',secret));
 assert.notEqual(credential,await classAuthPassword('1235','one@academy.invalid',secret));
 assert.notEqual(credential,await classAuthPassword(password,'two@academy.invalid',secret));
 assert.notEqual(credential,await classAuthPassword(password,'one@academy.invalid',secret+'changed'));
 assert.ok(credential.length>32);assert.equal(credential.includes(secret),false);
 await assert.rejects(classAuthPassword('123','one@academy.invalid',secret));
 await assert.rejects(classAuthPassword(password,'club@example.com',secret));
 await assert.rejects(classAuthPassword(password,'one@academy.invalid',''));
});
