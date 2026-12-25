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
