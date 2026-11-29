import test from "node:test";
import assert from "node:assert/strict";
import { gameHistory } from "../src/gameHistory.js";
import { avoidedPairs } from "../src/memberAvoidances.js";

test("history retains completed departed players, court and teams, excludes cancelled and active games", () => {
  const dashboard = {
    queueMatches: [{ id: "a", court_id: "court1", status: "completed", sequence: 1 }, { id: "b", court_id: "court2", status: "completed", sequence: 2 }, { id: "c", status: "playing" }, { id: "d", status: "cancelled" }],
    queueMatchPlayers: [{ match_id: "a", member_id: "departed", team: "A", position: 1 }, { match_id: "a", member_id: "partner", team: "A", position: 2 }, { match_id: "a", member_id: "opponent", team: "B", position: 1 }, { match_id: "b", member_id: "other", team: "B", position: 1 }],
  };
  const before = JSON.stringify(dashboard);
  assert.deepEqual(gameHistory(dashboard).map((m) => m.id), ["b", "a"]);
  const personal = gameHistory(dashboard, "departed");
  assert.equal(personal.length, 1);
  assert.equal(personal[0].court_id, "court1");
  assert.deepEqual(personal[0].players.map((p) => p.member_id), ["departed", "partner", "opponent"]);
  assert.deepEqual(gameHistory(dashboard, "unknown"), []);
  assert.equal(JSON.stringify(dashboard), before);
});

test("avoidance is symmetric for the whole court, deduplicated, and ignores unselected players", () => {
  const members = [{ id: "a", nickname: "A", avoided_member_ids: ["b", "a"] }, { id: "b", nickname: "B", avoided_member_ids: ["a", "c"] }, { id: "c", nickname: "C" }];
  assert.equal(avoidedPairs(["a", "b"], members).length, 1);
  assert.equal(avoidedPairs(["a", "b", "c"], members).length, 2);
  assert.deepEqual(avoidedPairs(["a", "c"], members), []);
  assert.deepEqual(avoidedPairs([], members), []);
});
