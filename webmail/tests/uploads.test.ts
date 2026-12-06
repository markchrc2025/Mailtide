import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import os from "node:os";
import path from "node:path";

process.env.UPLOAD_DIR = mkdtempSync(path.join(os.tmpdir(), "mt-up-"));
const u = await import("../src/lib/uploads.ts");
const me = "uat-settings@mailtide.sentire.solutions";

test("uploads: pieces in order make the whole file; a resent piece is accepted once", async () => {
  const m = await u.startUpload(me, "IMG 1.jpg", "image/jpeg", 5);
  assert.equal(await u.appendChunk(me, m.id, 0, new Uint8Array([1, 2, 3])), 3);
  assert.equal(await u.appendChunk(me, m.id, 0, new Uint8Array([1, 2, 3])), 3);
  await assert.rejects(u.appendChunk(me, m.id, 4, new Uint8Array([9])), /out of order/);
  assert.equal(await u.loadUpload(me, m.id), null);
  assert.equal(await u.appendChunk(me, m.id, 3, new Uint8Array([4, 5])), 5);
  const got = await u.loadUpload(me, m.id);
  assert.deepEqual([...got!.content], [1, 2, 3, 4, 5]);
  assert.equal(got!.meta.filename, "IMG 1.jpg");
});

test("uploads: over 25 MB refused at start; more bytes than announced refused", async () => {
  await assert.rejects(u.startUpload(me, "big.mp4", "video/mp4", 25 * 1024 * 1024 + 1), /25 MB/);
  const m = await u.startUpload(me, "a.txt", "text/plain", 2);
  await assert.rejects(u.appendChunk(me, m.id, 0, new Uint8Array([1, 2, 3])), /larger/);
});

test("uploads: each person sees only their own; removal and day-old sweep", async () => {
  const m = await u.storeWhole(me, "fwd.pdf", "application/pdf", Buffer.from("pdf"));
  assert.equal(await u.loadUpload("someone@else.com", m.id), null);
  assert.ok(await u.loadUpload(me, m.id));
  await u.removeUpload(me, m.id);
  assert.equal(await u.loadUpload(me, m.id), null);
  const old = await u.storeWhole(me, "old.pdf", "application/pdf", Buffer.from("x"));
  await u.sweep(me, Date.now() + 25 * 60 * 60 * 1000);
  assert.equal(await u.loadUpload(me, old.id), null);
});

test("uploads: names are made safe and ids checked", () => {
  assert.equal(u.cleanName('a/b\\c"d\r\n.pdf'), "a_b_c_d__.pdf");
  assert.equal(u.validId("../etc/passwd"), false);
});
