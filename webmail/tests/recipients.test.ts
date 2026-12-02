import { test } from "node:test";
import assert from "node:assert/strict";
import { deliveredNote, foldedLine, replyToDiffers, shortName, splitName } from "../src/lib/recipients.ts";

const me = "christian.canlubo@mcrctas.com";
const a = (name: string, address: string) => ({ name, address });

test("recipients: folded line shows me, names and Cc", () => {
  assert.equal(foldedLine([a("", me), a("Nica Palisoc", "nica@x.com")], [a("Paulo Riosa", "paulo@x.com")], me), "To: me, Nica Palisoc   Cc: Paulo Riosa");
});

test("recipients: long lists become +N, Cc left out when empty", () => {
  const to = [a("A", "a@x.com"), a("B", "b@x.com")];
  const cc = [a("C", "c@x.com"), a("D", "d@x.com"), a("E", "e@x.com")];
  assert.equal(foldedLine(to, cc, me), "To: A, B   Cc: C, +2");
  assert.equal(foldedLine(to, [], me), "To: A, B");
  assert.equal(foldedLine([a("A", "a@x.com"), a("B", "b@x.com"), a("C", "c@x.com"), a("D", "d@x.com")], cc, me), "To: A, B, C, +1   Cc: +3");
  assert.equal(foldedLine([], [], me), "To: undisclosed recipients");
});

test("recipients: short name falls back to the part before @", () => {
  assert.equal(shortName(a("", "uat-settings@mailtide.sentire.solutions"), me), "uat-settings");
  assert.equal(shortName(a("", "CHRISTIAN.CANLUBO@mcrctas.com"), me), "me");
});

test("recipients: delivered line only when not in To, Cc or Bcc", () => {
  const fwd = { to: [a("", "uat-settings@mailtide.sentire.solutions")], cc: [] };
  assert.equal(
    deliveredNote(fwd, ["crcanlubo@sentire.solutions", "uat-settings@mailtide.sentire.solutions"], "crcanlubo@sentire.solutions"),
    "crcanlubo@sentire.solutions (forwarded from uat-settings@mailtide.sentire.solutions)",
  );
  assert.match(deliveredNote(fwd, ["crcanlubo@sentire.solutions"], "crcanlubo@sentire.solutions") || "", /Bcc or through a group/);
  assert.equal(deliveredNote({ to: [a("", me)], cc: [] }, [me], me), null);
  assert.equal(deliveredNote({ to: [], cc: [], bcc: [a("", me)] }, [], me), null);
});

test("recipients: reply to shown only when different from the sender", () => {
  assert.equal(replyToDiffers([a("", "x@y.com")], []), false);
  assert.equal(replyToDiffers([a("", "x@y.com")], [a("", "X@y.com")]), false);
  assert.equal(replyToDiffers([a("", "x@y.com")], [a("", "accounts@y.com")]), true);
});

test("recipients: names split for a new contact", () => {
  assert.deepEqual(splitName("Paulo Riosa"), { first: "Paulo", last: "Riosa" });
  assert.deepEqual(splitName("Ma. Theresa Dela Cruz"), { first: "Ma. Theresa Dela", last: "Cruz" });
  assert.deepEqual(splitName("Nica"), { first: "Nica", last: "" });
  assert.deepEqual(splitName(""), { first: "", last: "" });
});

test("recipients: no delivered line on an email this mailbox sent (MTD-132)", () => {
  const sent = { from: [a("", me)], to: [a("", "demo@x.com")], cc: [], bcc: [a("", "g@gmail.com")] };
  assert.equal(deliveredNote(sent, [], me), null);
  assert.equal(deliveredNote({ ...sent, bcc: [] }, [], me), null);
});
