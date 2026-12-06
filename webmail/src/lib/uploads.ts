// Attachments uploaded one by one while an email is being written (MTD-137). Each file arrives in
// small pieces so a slow connection never runs into the gateway's time limit; Send and draft saves
// then only name the uploads. Files live in a private folder per person and are removed when the
// email is sent, when the person removes them, or after a day.
import { createHash, randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import os from "node:os";

/** Attachments per email, in total (owner, 6 Dec 2026). */
export const MAX_TOTAL = 25 * 1024 * 1024;
/** Largest piece accepted in one request. */
export const MAX_CHUNK = 2 * 1024 * 1024;
const KEEP_MS = 24 * 60 * 60 * 1000;
const ROOT = process.env.UPLOAD_DIR || path.join(os.tmpdir(), "mailtide-uploads");

export type UploadMeta = { id: string; filename: string; contentType: string; size: number; created: number };

const ID = /^[a-f0-9-]{36}$/;
const dirOf = (email: string) => path.join(ROOT, createHash("sha256").update(email.toLowerCase()).digest("hex").slice(0, 32));
const fileOf = (email: string, id: string) => path.join(dirOf(email), `${id}.bin`);
const metaOf = (email: string, id: string) => path.join(dirOf(email), `${id}.json`);

export const validId = (id: string) => ID.test(id);

/** File names as received, made safe to keep in an email header. */
export function cleanName(name: string): string {
  const n = name.replace(/[\u0000-\u001f\u007f"\\/]/g, "_").trim().slice(0, 200);
  return n || "attachment";
}

/** Starts an upload; the size is known up front so a file over the limit is refused at once. */
export async function startUpload(email: string, filename: string, contentType: string, size: number): Promise<UploadMeta> {
  if (!Number.isFinite(size) || size < 0) throw new Error("The file size could not be read.");
  if (size > MAX_TOTAL) throw new Error("Attachments can be up to 25 MB in total.");
  await sweep(email);
  const meta: UploadMeta = { id: randomUUID(), filename: cleanName(filename), contentType: (contentType || "application/octet-stream").slice(0, 200), size, created: Date.now() };
  await fs.mkdir(dirOf(email), { recursive: true, mode: 0o700 });
  await fs.writeFile(fileOf(email, meta.id), new Uint8Array(0), { mode: 0o600 });
  await fs.writeFile(metaOf(email, meta.id), JSON.stringify(meta), { mode: 0o600 });
  return meta;
}

/** Stores a whole file at once (an attachment copied from a stored email on the server). */
export async function storeWhole(email: string, filename: string, contentType: string, content: Buffer): Promise<UploadMeta> {
  const meta = await startUpload(email, filename, contentType, content.length);
  await fs.writeFile(fileOf(email, meta.id), content, { mode: 0o600 });
  return meta;
}

export async function readMeta(email: string, id: string): Promise<UploadMeta | null> {
  if (!validId(id)) return null;
  try {
    return JSON.parse(await fs.readFile(metaOf(email, id), "utf8")) as UploadMeta;
  } catch {
    return null;
  }
}

export async function received(email: string, id: string): Promise<number> {
  try {
    return (await fs.stat(fileOf(email, id))).size;
  } catch {
    return -1;
  }
}

/**
 * Adds one piece at the given offset. A piece sent again after a dropped connection is accepted
 * once (same offset as already stored is a no-op), so the browser can simply retry.
 */
export async function appendChunk(email: string, id: string, offset: number, chunk: Uint8Array): Promise<number> {
  const meta = await readMeta(email, id);
  if (!meta) throw new Error("This upload has expired. Attach the file again.");
  if (chunk.length > MAX_CHUNK) throw new Error("Upload piece too large.");
  const have = await received(email, id);
  if (offset + chunk.length <= have) return have;
  if (offset !== have) throw new Error(`Upload out of order (expected ${have}).`);
  if (have + chunk.length > meta.size) throw new Error("The file is larger than announced.");
  await fs.appendFile(fileOf(email, id), chunk);
  return have + chunk.length;
}

/** The finished file, or null when it is missing or incomplete. */
export async function loadUpload(email: string, id: string): Promise<{ meta: UploadMeta; content: Buffer } | null> {
  const meta = await readMeta(email, id);
  if (!meta) return null;
  try {
    const content = await fs.readFile(fileOf(email, id));
    return content.length === meta.size ? { meta, content } : null;
  } catch {
    return null;
  }
}

export async function removeUpload(email: string, id: string) {
  if (!validId(id)) return;
  await fs.rm(fileOf(email, id), { force: true });
  await fs.rm(metaOf(email, id), { force: true });
}

/** Removes this person's uploads older than a day. */
export async function sweep(email: string, now = Date.now()) {
  let names: string[] = [];
  try {
    names = await fs.readdir(dirOf(email));
  } catch {
    return;
  }
  for (const n of names.filter((x) => x.endsWith(".json"))) {
    const id = n.slice(0, -5);
    const meta = await readMeta(email, id);
    if (!meta || now - meta.created > KEEP_MS) await removeUpload(email, id);
  }
}
