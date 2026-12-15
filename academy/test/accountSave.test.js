import test from "node:test";
import assert from "node:assert/strict";
import { saveAcademyAccount } from "../src/accountSave.js";

const input = { username: "Example", password: "test-password", userId: "student-id" };

test("restores the same Class account after a successful password change invalidates its old session", async () => {
  const calls = [];
  const result = await saveAcademyAccount(input, {
    async save() {
      calls.push("save");
      return { ok: true, username: "example" };
    },
    async signIn(...args) {
      calls.push("sign-in");
      assert.deepEqual(args, ["example", input.password, input.userId]);
    },
  });

  assert.deepEqual(calls, ["save", "sign-in"]);
  assert.deepEqual(result, { username: "example", needsSignIn: false });
});

test("reports the password as saved and requests sign-in when session restoration fails", async () => {
  let saves = 0;
  const result = await saveAcademyAccount(input, {
    async save() {
      saves++;
      return { ok: true, username: "example" };
    },
    async signIn() {
      throw new Error("Auth session missing!");
    },
  });

  assert.equal(saves, 1);
  assert.deepEqual(result, { username: "example", needsSignIn: true });
});

test("only attempts sign-in after a confirmed password save", async () => {
  const signIn = () => assert.fail("should not start a new session");
  await assert.rejects(saveAcademyAccount(input, {
    async save() { throw new Error("Username already exists"); },
    signIn,
  }), /Username already exists/);
  assert.deepEqual(await saveAcademyAccount({ ...input, password: "" }, {
    async save() { return { ok: true, username: "example" }; },
    signIn,
  }), { username: "example", needsSignIn: false });
});
