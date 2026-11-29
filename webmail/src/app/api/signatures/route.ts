import { z } from "zod";
import { authed, fail, json } from "@/lib/http";
import { hasDb } from "@/lib/db";
import { TEAM, deleteSignature, findSignature, saveSignature, senderBoxes, setDefaults, signatureData } from "@/lib/signatures";

export const dynamic = "force-dynamic";

const MAX_PER_BOX = 20;
const NOT_READY = "Signatures are not available yet. Please try again later.";
const NO_BOX = "You can't send from that mailbox.";
const NO_TEAM = "Only members with Full access can change the team's signatures.";

/** The person's signatures, the team signatures of their shared mailboxes, the defaults, and the addresses they can sign for. */
export const GET = authed(async (user) => json(await signatureData(user.email)));

const Save = z.object({
  id: z.number().int().positive().optional(),
  mailbox: z.string().trim().toLowerCase().email().max(254),
  /** A team signature: for a shared mailbox, offered to everyone who sends from it. */
  team: z.boolean().default(false),
  name: z.string().trim().min(1).max(60),
  body: z.string().max(4000).refine((s) => s.trim().length > 0),
  defaultNew: z.boolean().optional(),
  defaultReply: z.boolean().optional(),
});

/** Adds a signature, or changes one (with id). The two ticks set or clear it as a default (the team's default for a team signature). */
export const POST = authed(async (user, req: Request) => {
  if (!hasDb()) return fail(NOT_READY, 503);
  const p = Save.safeParse(await req.json().catch(() => null));
  if (!p.success) return fail("Give the signature a name and some text.");
  const b = p.data;
  const box = (await senderBoxes(user.email)).find((x) => x.address === b.mailbox);
  if (!box) return fail(NO_BOX, 403);
  if (b.team && !(box.shared && box.manage)) return fail(NO_TEAM, 403);
  const owner = b.team ? TEAM : user.email.toLowerCase();
  const before = await signatureData(user.email);
  const same = before.signatures.filter((s) => s.mailbox === b.mailbox && !!s.team === b.team);
  if (same.some((s) => s.id !== b.id && s.name.toLowerCase() === b.name.toLowerCase())) return fail("There is already a signature with that name.");
  if (!b.id && same.length >= MAX_PER_BOX) return fail(`You can keep up to ${MAX_PER_BOX} signatures for one mailbox.`);
  const id = await saveSignature(owner, { id: b.id, mailbox: b.mailbox, name: b.name, body: b.body.replace(/\r\n/g, "\n").trim() });
  if (!id) return fail("That signature no longer exists.", 404);
  const cur = (b.team ? before.teamDefaults : before.defaults)[b.mailbox] || { forNew: null, forReply: null };
  await setDefaults(owner, b.mailbox, {
    forNew: b.defaultNew === undefined ? undefined : b.defaultNew ? id : cur.forNew === id ? null : undefined,
    forReply: b.defaultReply === undefined ? undefined : b.defaultReply ? id : cur.forReply === id ? null : undefined,
  });
  return json({ ok: true, id, ...(await signatureData(user.email)) });
});

const Defaults = z.object({
  mailbox: z.string().trim().toLowerCase().email().max(254),
  team: z.boolean().default(false),
  forNew: z.number().int().positive().nullable().optional(),
  forReply: z.number().int().positive().nullable().optional(),
});

/** Sets which signature new emails and replies start with, for one mailbox: the person's own choice, or the team's. */
export const PUT = authed(async (user, req: Request) => {
  if (!hasDb()) return fail(NOT_READY, 503);
  const p = Defaults.safeParse(await req.json().catch(() => null));
  if (!p.success) return fail("The choice could not be read.");
  const box = (await senderBoxes(user.email)).find((x) => x.address === p.data.mailbox);
  if (!box) return fail(NO_BOX, 403);
  if (p.data.team && !(box.shared && box.manage)) return fail(NO_TEAM, 403);
  await setDefaults(p.data.team ? TEAM : user.email.toLowerCase(), p.data.mailbox, { forNew: p.data.forNew, forReply: p.data.forReply });
  return json({ ok: true, ...(await signatureData(user.email)) });
});

export const DELETE = authed(async (user, req: Request) => {
  if (!hasDb()) return fail(NOT_READY, 503);
  const id = Number(new URL(req.url).searchParams.get("id") || 0);
  if (!Number.isInteger(id) || id <= 0) return fail("Which signature?");
  const sig = await findSignature(id);
  // Someone else's signature answers the same as one that does not exist.
  const gone = fail("That signature no longer exists.", 404);
  if (!sig) return gone;
  if (sig.owner === TEAM) {
    const box = (await senderBoxes(user.email)).find((x) => x.address === sig.mailbox);
    if (!box) return gone;
    if (!box.manage) return fail(NO_TEAM, 403);
  } else if (sig.owner !== user.email.toLowerCase()) return gone;
  await deleteSignature(id);
  return json({ ok: true, ...(await signatureData(user.email)) });
});
