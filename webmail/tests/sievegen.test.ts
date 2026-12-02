import { test } from "node:test";
import assert from "node:assert/strict";
import { EMPTY_FILTERS, buildSieve, cleanFilters, filtersProblem } from "../src/lib/sievegen.ts";

const opts = { trash: "Trash", ownDomains: ["mcrctas.com"] };

test("sieve: nothing on gives no script", () => {
  assert.equal(buildSieve(EMPTY_FILTERS, opts), null);
});

test("sieve: automatic reply with dates, inside the organization only", () => {
  const f = { ...EMPTY_FILTERS, autoReply: { on: true, useDates: true, from: "2026-12-20", to: "2027-01-03", subject: 'Away "now"', message: "Back Jan 3.\n.hidden", outside: false } };
  const s = buildSieve(f, opts)!;
  assert.match(s, /require \["fileinto", "vacation"/);
  assert.match(s, /currentdate :zone "\+0800" :value "ge" "date" "2026-12-20"/);
  assert.match(s, /address :domain :is "from" \["mcrctas.com"\]/);
  assert.match(s, /:subject "Away \\"now\\""/);
  assert.match(s, /\n\.\.hidden\n\.\n;/);
});

test("sieve: forwarding and rules", () => {
  const f = {
    autoReply: EMPTY_FILTERS.autoReply,
    forward: { on: true, to: "me@gmail.com", keepCopy: true },
    rules: [{ name: "Bills", on: true, match: "any" as const, conds: [{ field: "from" as const, contains: "meralco" }, { field: "subject" as const, contains: "bill" }], actions: [{ kind: "move" as const, value: "Bills" }, { kind: "read" as const }], stop: true }],
  };
  const s = buildSieve(f, opts)!;
  assert.match(s, /if anyof \(address :contains "from" "meralco", header :contains "subject" "bill"\)/);
  assert.match(s, /addflag "\\\\Seen";\n  fileinto "Bills";\n  stop;/);
  assert.match(s, /redirect :copy "me@gmail.com";/);
});

test("sieve: problems are caught and junk is cleaned", () => {
  assert.match(filtersProblem({ ...EMPTY_FILTERS, forward: { on: true, to: "nope", keepCopy: true } }) ?? "", /address/);
  assert.match(filtersProblem({ ...EMPTY_FILTERS, autoReply: { ...EMPTY_FILTERS.autoReply, on: true, message: " " } }) ?? "", /message/);
  const c = cleanFilters({ forward: { on: "yes", to: 5 }, rules: [{ conds: [{ field: "evil", contains: "x" }], actions: [{ kind: "rm -rf" }] }] });
  assert.equal(c.forward.on, false);
  assert.equal(c.rules[0].conds[0].field, "from");
  assert.equal(c.rules[0].actions[0].kind, "read");
});
