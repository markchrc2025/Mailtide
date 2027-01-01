import { test } from "node:test";
import assert from "node:assert/strict";
import { receiveProblem, splitRecords } from "../src/lib/domainrules.ts";

test("records that move email are kept for the switch", () => {
  const all = ["MX", "TXT (SPF)", "TXT (DKIM)", "TXT (DMARC)", "CNAME"].map((type) => ({ type }));
  const { early, atSwitch } = splitRecords(all);
  assert.deepEqual(early.map((c) => c.type), ["TXT (DKIM)", "TXT (DMARC)"]);
  assert.deepEqual(atSwitch.map((c) => c.type), ["MX", "TXT (SPF)", "CNAME"]);
});

test("a domain with no mailbox cannot start receiving", () => {
  assert.match(receiveProblem("a.com", 0) ?? "", /at least one mailbox on a\.com/);
  assert.equal(receiveProblem("a.com", 1), null);
});
