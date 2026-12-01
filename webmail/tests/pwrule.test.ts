import { test } from "node:test";
import assert from "node:assert/strict";
import { PW_MIN, passwordProblem } from "../src/lib/pwrule.ts";

test("password rules: 12 characters, not the current one, both typed the same", () => {
  assert.equal(PW_MIN, 12);
  assert.match(passwordProblem("short", "old") ?? "", /at least 12/);
  assert.match(passwordProblem("x".repeat(129), "old") ?? "", /at most 128/);
  assert.match(passwordProblem("Temporary-12345", "Temporary-12345") ?? "", /different/);
  assert.match(passwordProblem("Brand-new-pass-1", "old", "Brand-new-pass-2") ?? "", /match/);
  assert.equal(passwordProblem("Brand-new-pass-1", "old", "Brand-new-pass-1"), null);
  assert.equal(passwordProblem("Brand-new-pass-1", "old"), null);
});
