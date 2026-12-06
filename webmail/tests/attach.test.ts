import { test } from "node:test";
import assert from "node:assert/strict";
import { dragHasFiles, fitFiles, MAX_TOTAL, mb, parseAttachmentUrl, sendGate, statusLine, usedBytes } from "../src/lib/attach.ts";

const MB = 1024 * 1024;

test("attach: 25 MB in total, a 25 MB file alone fits", () => {
  assert.equal(MAX_TOTAL, 25 * MB);
  assert.deepEqual(fitFiles([{ name: "big.mp4", size: 25 * MB }], 0).take.length, 1);
});

test("attach: a file over the room left is refused with its name and the room left", () => {
  const r = fitFiles([{ name: "Scanned_contract.pdf", size: 6.3 * MB }], 22 * MB);
  assert.equal(r.take.length, 0);
  assert.equal(r.message, '"Scanned_contract.pdf" (6.3 MB) was not added: attachments can be up to 25 MB in total, and 3.0 MB is left.');
});

test("attach: files that fit are kept in order, later ones refused", () => {
  const r = fitFiles([{ name: "a", size: 10 * MB }, { name: "b", size: 10 * MB }, { name: "c", size: 10 * MB }, { name: "d", size: 1 * MB }], 0);
  assert.deepEqual(r.take.map((f) => f.name), ["a", "b", "d"]);
  assert.match(r.message, /^"c" \(10\.0 MB\) was not added/);
});

test("attach: failed uploads do not use room", () => {
  assert.equal(usedBytes([{ size: 5 * MB, status: "done" }, { size: 4 * MB, status: "uploading" }, { size: 9 * MB, status: "failed" }]), 9 * MB);
});

test("attach: status lines", () => {
  assert.equal(statusLine({ status: "uploading", progress: 0.629, size: 4.8 * MB }), "Uploading 62% · 4.8 MB");
  assert.equal(statusLine({ status: "done", progress: 1, size: 1.2 * MB }), "Attached · 1.2 MB");
  assert.equal(statusLine({ status: "failed", progress: 0.3, size: MB }), "Upload stopped. Check your connection.");
  assert.equal(mb(0), "0.0 MB");
});

test("attach: send waits for uploads and stops on a failed one", () => {
  assert.equal(sendGate([]), "ready");
  assert.equal(sendGate([{ status: "done" }, { status: "uploading" }]), "wait");
  assert.equal(sendGate([{ status: "uploading" }, { status: "failed" }]), "failed");
});

test("attach: attachment links", () => {
  assert.deepEqual(parseAttachmentUrl("/api/messages/12/attachments/0?folder=INBOX"), { uid: 12, index: 0, folder: "INBOX", mbox: "" });
  assert.deepEqual(parseAttachmentUrl("/api/messages/7/attachments/2?folder=Drafts&mbox=support%40x.com"), { uid: 7, index: 2, folder: "Drafts", mbox: "support@x.com" });
  assert.equal(parseAttachmentUrl("/other"), null);
});

test("attach: only drags with files light up the drop area", () => {
  assert.equal(dragHasFiles(["Files"]), true);
  assert.equal(dragHasFiles(["text/plain", "text/html"]), false);
  assert.equal(dragHasFiles(undefined), false);
});
