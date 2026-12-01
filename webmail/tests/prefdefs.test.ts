import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_PREFS, cleanPrefs, formatDay } from "../src/lib/prefdefs.ts";

test("settings: unknown keys and bad values fall back to the defaults", () => {
  assert.deepEqual(cleanPrefs(null), DEFAULT_PREFS);
  const p = cleanPrefs({ dateFormat: "dmy", timeFormat: "25", weekStart: 1, shortcuts: "yes", hacker: true, timeZone: "Mars/Base" }, (z) => z !== "Mars/Base");
  assert.equal(p.dateFormat, "dmy");
  assert.equal(p.timeFormat, "12");
  assert.equal(p.weekStart, 1);
  assert.equal(p.shortcuts, true);
  assert.equal(p.timeZone, "Asia/Manila");
  assert.equal("hacker" in p, false);
});

test("settings: date formats", () => {
  const d = { y: 2026, m: 12, d: 1 };
  assert.equal(formatDay(d, "mdy"), "12/1/2026");
  assert.equal(formatDay(d, "dmy"), "1/12/2026");
  assert.equal(formatDay(d, "ymd"), "2026-12-01");
  assert.equal(formatDay(d, "mon"), "Dec 1, 2026");
});
