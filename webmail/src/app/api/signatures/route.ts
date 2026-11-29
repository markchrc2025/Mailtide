import { z } from "zod";
import { authed, fail, json } from "@/lib/http";
import { hasDb } from "@/lib/db";
import { deleteSignature, saveSignature, senderBoxes, setDefaults, signatureData } from "@/lib/signatures";

export const dynamic = "force-dynamic";

const MAX_PER_BOX = 20;
const NOT_READY = "Signatures are not available yet. Please try again later.";

/** The person's signatures, their defaults, and the addresses they can sign for. */
export const GET = authed(async (user) => {
  const [data, mailboxes] = await Promise.all([signatureData(user.email), senderBoxes(user.email)]);
  return json({ ...data, mailboxes });
});

const Save = z.object({
  id: z.number().int().positive().optional(),
  mailbox: z.string().trim().toLowerCase().email().max(254),
  name: z.string().trim().min(1).max(60),
  body: z.string().max(4000).refine((s) => s.trim().length > 0),
  defaultNew: z.boolean().optional(),
  defaultReply: z.boolean().optional(),
});

/** Adds a signature, or changes one (with id). The two ticks set or clear it as a default. */
export const POST = authed(async (user, req: Request) => {
  if (!hasDb()) return fail(NOT_READY, 503);
  const p = Save.safeParse(await req.json().catch(() => null));
  if (!p.success) return fail("Give the signature a name and some text.");
  const b = p.data;
  const boxes = await senderBoxes(user.email);
  if (!boxes.some((x) => x.address === b.mailbox)) return fail("You can't send from that mailbox.", 403);
  const before = await signatureData(user.email);
  const mine = before.signatures.filter((s) => s.mailbox === b.mailbox);
  if (mine.some((s) => s.id !== b.id && s.name.toLowerCase() === b.name.toLowerCase())) return fail("You already have a signature with that name.");
  if (!b.id && mine.length >= MAX_PER_BOX) return fail(`You can keep up to ${MAX_PER_BOX} signatures for one mailbox.`);
  const id = await saveSignature(user.email, { id: b.id, mailbox: b.mailbox, name: b.name, body: b.body.replace(/\r\n/g, "\n").trim() });
  if (!id) return fail("That signature no longer exists.", 404);
  const cur = before.defaults[b.mailbox] || { forNew: null, forReply: null };
  await setDefaults(user.email, b.mailbox, {
    forNew: b.defaultNew === undefined ? undefined : b.defaultNew ? id : cur.forNew === id ? null : undefined,
    forReply: b.defaultReply === undefined ? undefined : b.defaultReply ? id : cur.forReply === id ? null : undefined,
  });
  return json({ ok: true, id, ...(await signatureData(user.email)) });
});

const Defaults = z.object({
  mailbox: z.string().trim().toLowerCase().email().max(254),
  forNew: z.number().int().positive().nullable().optional(),
  forReply: z.number().int().positive().nullable().optional(),
});

/** Sets which signature new emails and replies start with, for one mailbox. */
export const PUT = authed(async (user, req: Request) => {
  if (!hasDb()) return fail(NOT_READY, 503);
  const p = Defaults.safeParse(await req.json().catch(() => null));
  if (!p.success) return fail("The choice could not be read.");
  const boxes = await senderBoxes(user.email);
  if (!boxes.some((x) => x.address === p.data.mailbox)) return fail("You can't send from that mailbox.", 403);
  await setDefaults(user.email, p.data.mailbox, { forNew: p.data.forNew, forReply: p.data.forReply });
  return json({ ok: true, ...(await signatureData(user.email)) });
});

export const DELETE = authed(async (user, req: Request) => {
  if (!hasDb()) return fail(NOT_READY, 503);
  const id = Number(new URL(req.url).searchParams.get("id") || 0);
  if (!Number.isInteger(id) || id <= 0) return fail("Which signature?");
  if (!(await deleteSignature(user.email, id))) return fail("That signature no longer exists.", 404);
  return json({ ok: true, ...(await signatureData(user.email)) });
});
