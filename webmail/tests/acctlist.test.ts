import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_ACCOUNTS, enterAccount, forgetAccount, knownAccounts, setCurrentPassword, signOutCurrent } from "../src/lib/acctlist.ts";

test("accounts: add, switch, sign out, forget", () => {
  const s: { email?: string; password?: string; name?: string; accounts?: { email: string; password?: string; name?: string }[] } = {};
  assert.equal(enterAccount(s, "a@x.com", "pa", "Ann"), true);
  assert.equal(enterAccount(s, "b@x.com", "pb"), true);
  assert.equal(s.email, "b@x.com");
  assert.deepEqual(knownAccounts(s).map((a) => [a.email, a.signedIn, a.active]), [["a@x.com", true, false], ["b@x.com", true, true]]);
  // Signing out keeps the account, signed out, and moves to the next signed-in one.
  assert.equal(signOutCurrent(s), "a@x.com");
  assert.equal(s.password, "pa");
  assert.deepEqual(knownAccounts(s).map((a) => [a.email, a.signedIn, a.active]), [["a@x.com", true, true], ["b@x.com", false, false]]);
  // Signing in again with the same address (any case) does not add a second entry.
  enterAccount(s, "B@X.com", "pb2");
  assert.equal(knownAccounts(s).length, 2);
  setCurrentPassword(s, "pb3");
  assert.equal(s.accounts!.find((a) => a.email.toLowerCase() === "b@x.com")!.password, "pb3");
  forgetAccount(s, "b@x.com");
  assert.equal(s.email, "a@x.com");
  assert.deepEqual(knownAccounts(s).map((a) => a.email), ["a@x.com"]);
  signOutCurrent(s);
  assert.equal(s.email, undefined);
  assert.equal(knownAccounts(s)[0].signedIn, false);
});

test("accounts: at most five per browser", () => {
  const s: { accounts?: { email: string; password?: string }[]; email?: string; password?: string } = {};
  for (let i = 0; i < MAX_ACCOUNTS; i++) assert.equal(enterAccount(s, `u${i}@x.com`, "p"), true);
  assert.equal(enterAccount(s, "new@x.com", "p"), false);
  assert.equal(enterAccount(s, "u0@x.com", "p2"), true);
});
