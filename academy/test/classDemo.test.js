import test from "node:test";
import assert from "node:assert/strict";
import { classHome, demoEntry } from "../src/demoMode.js";
import { createDemoRepository } from "../src/demoRepository.js";
import { academyDemoCard, academyRoute } from "../../supabase/functions/_shared/academyRouting.js";

const message = (text,source={type:"user"}) => ({type:"message",source,message:{type:"text",text}});
test("personal demo buttons stay in Class and groups cannot trigger them", async()=>{
  const buttons=academyDemoCard(message("ทดลองเรียนแบด")).contents.footer.contents;
  assert.equal(buttons.length,3);
  for(const {action} of buttons){
    const url=new URL(action.uri);
    assert.equal(url.pathname,"/badminton-club/academy/");
    assert.equal(demoEntry(url.search,false).enabled,true);
    assert.equal(academyDemoCard(message(action.label)).contents.footer.contents[0].action.uri,url.href);
    assert.equal(academyDemoCard(message(action.label,{type:"group",groupId:"school"})),null);
    assert.equal(academyDemoCard(message(action.label,{type:"room",roomId:"room"})),null);
    assert.equal(academyRoute(message(action.label),{}),false);
  }
  assert.equal(academyDemoCard(message("ลงชื่อเรียน")),null);
  assert.equal(academyRoute(message("ลงชื่อเรียน"),{}),true);
  assert.equal(demoEntry("?app=academy&view=payments",false).enabled,false);
  assert.equal(classHome("/badminton-club/"),classHome("/badminton-club/academy/"));
  const repo=createDemoRepository();
  const signup=new URL(buttons[0].action.uri);
  const student=await repo.getCurrentUser(demoEntry(signup.search,false).role);
  assert.equal(student.role,"student");
  const id=signup.searchParams.get("session");
  await repo.register(id,student,"17:30");
  assert.equal((await repo.listSessions()).find(s=>s.id===id).registrations.find(r=>r.studentId===student.id).arrivalTime,"17:30");
});
test("simulated payment and review never change another demo instance",async()=>{
  const repo=createDemoRepository();
  await repo.submitPayment(["invoice-1"]);
  await assert.rejects(repo.submitPayment(["invoice-1"]));
  const review=(await repo.listPaymentReviews()).find(r=>r.invoiceIds.includes("invoice-1"));
  await repo.reviewPayment(review.id,true);
  assert.equal((await repo.listInvoices())[0].status,"paid");
  assert.equal((await createDemoRepository().listInvoices())[0].status,"unpaid");
});
