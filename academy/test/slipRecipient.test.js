import test from "node:test";
import assert from "node:assert/strict";
import { checkClassSlipRecipient, classSlipRecipient } from "../src/slipRecipient.js";
const known=[classSlipRecipient];
const name=classSlipRecipient.account_name;
const slip=(detail)=>`จาก นาย ตัวอย่าง\nไปยัง นาย ${name}\n${detail}\nจำนวนเงิน 150.00`;

test("matches only a complete account for the recognized Class slip recipient",()=>{
  for(const account of ["409 071587 1","409-0-71587-1","๔๐๙๐๗๑๕๘๗๑"]){
    assert.equal(checkClassSlipRecipient(slip(account),known),"match");
  }
  assert.equal(checkClassSlipRecipient(slip("4090715870"),known),"mismatch");
  assert.equal(checkClassSlipRecipient(slip("XXX-X-X1587-X"),known),"name_only");
  assert.equal(checkClassSlipRecipient(slip(""),known),"name_only");
});

test("does not match the sender's account or a transaction reference",()=>{
  assert.equal(checkClassSlipRecipient(`จาก นาย ${name}\n4090715871\nไปยัง นาย ตัวอย่าง\n9999999999`,known),"unclear");
  assert.equal(checkClassSlipRecipient(slip("เลขที่รายการ: 4090715871"),known),"name_only");
});
