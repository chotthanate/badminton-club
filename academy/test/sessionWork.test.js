import test from "node:test";
import assert from "node:assert/strict";
import { pendingBillingSessions, selectWorkingSession } from "../src/sessionWork.js";

const today = "2026-12-25";
const sessions = [
  {id: "past", date: "2026-12-24", status: "open"},
  {id: "locked", date: today, status: "finalized"},
  {id: "cancelled", date: today, status: "cancelled"},
  {id: "current", date: today, status: "open"},
  {id: "later", date: "2026-12-26", status: "open"},
];

test("selected class stays pinned across midnight and refresh, missing IDs never substitute another class", () => {
  assert.equal(selectWorkingSession(sessions, "past", today).id, "past");
  assert.equal(selectWorkingSession(sessions, "current", "2026-12-26").id, "current");
  assert.equal(selectWorkingSession(sessions, "deleted", today), undefined);
  assert.equal(selectWorkingSession(sessions, "", today).id, "current");
});

test("pending includes prior unfinalized classes but excludes cancelled, future and locked classes", () => {
  assert.deepEqual(pendingBillingSessions(sessions, today).map((row) => row.id), ["past", "current"]);
});

test("history places today's draft above future classes and orders past dates newest first", async()=>{
  const {classHistory}=await import("../src/sessionWork.js");
  const draft={id:"draft",date:today,startTime:"19:00",endTime:"21:00",status:"draft"};
  const past=[{date:"2026-12-20",status:"finalized"},{date:"2026-12-23",status:"finalized"}];
  for(const status of ["draft","open"]){
    const result=classHistory([...past,sessions[4],{...draft,status}],today,"16:00");
    assert.equal(result.current.id,"draft");
    assert.deepEqual(result.history,[past[1],past[0]]);
    assert.deepEqual(result.future,[sessions[4]]);
  }
  assert.equal(classHistory(past,today).first,past[1]);
  assert.deepEqual(pendingBillingSessions([draft],today),[]);
});
