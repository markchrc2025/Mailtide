import { z } from "zod";
import { authed, fail, json } from "@/lib/http";
import { simpleParser } from "mailparser";
import { appendChunk, MAX_CHUNK, removeUpload, startUpload, storeWhole, validId } from "@/lib/uploads";
import { boxFor } from "@/lib/shared";
import { withFolder } from "@/lib/imap";

export const dynamic = "force-dynamic";

const Start = z.object({ filename: z.string().max(255), contentType: z.string().max(200).default(""), size: z.number().int().nonnegative() });
const Copy = z.object({ copy: z.object({ uid: z.number().int().positive(), folder: z.string().max(300), index: z.number().int().nonnegative() }) });

/** Starts an attachment upload (MTD-137): name, type and size first, then the pieces with PUT. */
export const POST = authed(async (user, req: Request) => {
  const body = await req.json().catch(() => null);
  // An attachment of a stored email (forwarding, or a draft opened again) is copied on the server,
  // so nothing travels through the person's connection. ?mbox= names a shared mailbox, as elsewhere.
  const c = Copy.safeParse(body);
  if (c.success) {
    const box = await boxFor(user, req, "read");
    const { uid, folder, index } = c.data.copy;
    const att = await withFolder(box, folder, async (cl) => {
      const m = await cl.fetchOne(String(uid), { source: true }, { uid: true });
      if (!m || !m.source) return null;
      return (await simpleParser(m.source)).attachments[index] ?? null;
    });
    if (!att) return fail("Attachment not found.", 404);
    try {
      const meta = await storeWhole(user.email, att.filename || `attachment-${index + 1}`, att.contentType, att.content);
      return json({ id: meta.id, size: meta.size, filename: meta.filename, contentType: meta.contentType });
    } catch (e) {
      return fail((e as Error).message);
    }
  }
  const p = Start.safeParse(body);
  if (!p.success) return fail("The file could not be read.");
  try {
    const meta = await startUpload(user.email, p.data.filename, p.data.contentType, p.data.size);
    return json({ id: meta.id, chunk: MAX_CHUNK });
  } catch (e) {
    return fail((e as Error).message);
  }
});

/** One piece of the file: ?id=<upload>&offset=<bytes already sent>, body = the raw bytes. */
export const PUT = authed(async (user, req: Request) => {
  const u = new URL(req.url);
  const id = u.searchParams.get("id") || "";
  const offset = Number(u.searchParams.get("offset"));
  if (!validId(id) || !Number.isInteger(offset) || offset < 0) return fail("Bad upload.");
  const len = Number(req.headers.get("content-length") || 0);
  if (len > MAX_CHUNK) return fail("Upload piece too large.", 413);
  const chunk = new Uint8Array(await req.arrayBuffer());
  try {
    return json({ received: await appendChunk(user.email, id, offset, chunk) });
  } catch (e) {
    return fail((e as Error).message, 409);
  }
});

/** Removes an upload the person took off the email. */
export const DELETE = authed(async (user, req: Request) => {
  const id = new URL(req.url).searchParams.get("id") || "";
  await removeUpload(user.email, id);
  return json({ ok: true });
});
