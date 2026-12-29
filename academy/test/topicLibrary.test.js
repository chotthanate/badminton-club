import test from "node:test";
import assert from "node:assert/strict";
import {createDemoRepository} from "../src/demoRepository.js";
import {topicCatalog} from "../src/lessonLibrary.js";
import {buildBillingPreview} from "../src/billing.js";

test("15 topics can be reused without copying grades or mutating the previous class",async()=>{
  const repo=createDemoRepository();
  for(let i=1;i<=15;i++) await repo.createTopic({title:"Topic "+i,description:"Practice",kpis:[{name:"Test",maximum:20}]});
  const library=await repo.listLibrary();
  const topicIds=library.map(t=>t.id);
  const a=await repo.createSession({date:"2026-01-01",topicIds});
  const b=await repo.createSession({date:"2026-01-03",topicIds:[]});
  await repo.copyTopics(b.id,topicIds);
  const sessions=await repo.listSessions();
  const copies=sessions.find(s=>s.id===b.id).lessons;
  assert.equal(copies.length,15);
  assert.notEqual(copies[0].kpis[0].id,a.lessons[0].kpis[0].id);
  assert.deepEqual(copies[0].kpis[0].scores,{});
  assert.deepEqual(topicCatalog(library,sessions)[0].dates.sort(),[a.date,b.date]);
  await assert.rejects(repo.copyTopics(b.id,topicIds));
});
test("teachers attending as students share court, water and personal purchases only",()=>{
  const attendees=["a","b","c"].map((studentId,i)=>({studentId,attendance:"present",tuitionWaived:i>0,participationRole:i===2?"teacher":"student"}));
  const preview=buildBillingPreview({attendees,serviceFeeSatang:5000,courtCostSatang:9000,teacherWaterSatang:2001,
    purchases:[{studentId:"b",unitPriceSatang:1000,quantity:2}]});
  assert.deepEqual(preview.rows.map(r=>r.totalSatang),[10501,7500]);
});
