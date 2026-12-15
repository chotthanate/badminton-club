import assert from "node:assert/strict";
import test from "node:test";
import { buildSessionSchedule, todayIso } from "../src/sessionSchedule.js";

test("the default class date is an ISO input date in Bangkok even across UTC midnight",()=>{
  assert.equal(todayIso(new Date("2026-12-14T17:01:00Z")),"2026-12-15");
  assert.equal(todayIso(new Date("2026-12-14T16:59:00Z")),"2026-12-14");
});

test("invalid dates, empty time fields and reversed times are rejected before creating a class",()=>{
  const input={date:"2026-12-15",startTime:"21:00",endTime:"23:00"};
  assert.equal(buildSessionSchedule(input).startsAt,"2026-12-15T21:00:00+07:00");
  for(const invalid of [{date:"2026-02-31"},{date:""},{endTime:""},{endTime:"20:00"}]){
    assert.throws(()=>buildSessionSchedule({...input,...invalid}));
  }
});
