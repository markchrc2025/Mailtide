import { test } from "node:test";
import assert from "node:assert/strict";
import { pageCount, pinnedFirst, splitPins } from "../src/lib/pins.ts";
import { groupRows } from "../src/lib/thread.ts";

test("splitPins puts pins on top and never lists them twice", () => {
  assert.deepEqual(splitPins([9, 8, 7, 6], [6, 8]), { pins: [8, 6], rest: [9, 7] });
  assert.deepEqual(splitPins([9, 8], []), { pins: [], rest: [9, 8] });
  assert.deepEqual(splitPins([9, 8], [3]), { pins: [], rest: [9, 8] }, "a pin that is not in the list is ignored");
});

test("splitPins leaves pins over the limit in their normal place", () => {
  assert.deepEqual(splitPins([5, 4, 3, 2], [5, 4, 3], 2), { pins: [5, 4], rest: [3, 2] });
});

test("a conversation with one pinned email is pinned as a whole", () => {
  const base = { seen: true, flagged: false, attachments: false };
  const g = groupRows([
    { ...base, uid: 9, subject: "Lunch", date: "2026-12-29T10:00:00Z", messageId: "<9@x>", pinned: false },
    { ...base, uid: 8, subject: "Re: Letter", date: "2026-12-28T10:00:00Z", messageId: "<8@x>", inReplyTo: "<2@x>", pinned: false },
    { ...base, uid: 2, subject: "Letter", date: "2026-12-01T10:00:00Z", messageId: "<2@x>", pinned: true },
  ]);
  const out = pinnedFirst(g);
  assert.deepEqual(out.map((r) => [r.uid, !!r.pinned]), [[8, true], [9, false]]);
});

test("pageCount does not count the pinned group", () => {
  assert.equal(pageCount(41, 1, 40), 1);
  assert.equal(pageCount(42, 1, 40), 2);
  assert.equal(pageCount(1, 1, 40), 1);
});
