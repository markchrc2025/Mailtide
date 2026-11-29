// Email signatures, kept in MailTide's own database. Each person keeps their own set for their
// mailbox and for every shared mailbox they may send from. A shared mailbox can also have team
// signatures (owner "*"), offered to everyone who sends from it and managed by members with Full access.
import { hasDb, q } from "./db";
import { sharedFor } from "./shared";
import type { Signature, SignatureData, SignatureDefaults } from "./compose";

export const TEAM = "*";
export type SenderBox = { address: string; label: string; shared: boolean; manage: boolean };

/** The addresses this person can send from: their own, then shared mailboxes with Send as or Full access. */
export async function senderBoxes(email: string): Promise<SenderBox[]> {
  const me = email.toLowerCase();
  const shared = await sharedFor(me).catch(() => []);
  return [
    { address: me, label: me, shared: false, manage: false },
    ...shared.filter((s) => s.access !== "read").map((s) => ({ address: s.address.toLowerCase(), label: `${s.name} (${s.address})`, shared: true, manage: s.access === "full" })),
  ];
}

export type FullSignatureData = SignatureData & { mailboxes: SenderBox[]; teamDefaults: SignatureDefaults };

/**
 * A person's signatures and the team signatures of their shared mailboxes.
 * defaults is what a new email starts with: the person's own choice, else the team's.
 */
export async function signatureData(email: string): Promise<FullSignatureData> {
  const mailboxes = await senderBoxes(email);
  if (!hasDb()) return { ready: false, signatures: [], defaults: {}, teamDefaults: {}, mailboxes };
  const owner = email.toLowerCase();
  const sharedAddrs = mailboxes.filter((b) => b.shared).map((b) => b.address);
  const signatures = await q<Signature>(
    "select id::int as id, mailbox, name, body, (owner = $2) as team from signatures where owner = $1 or (owner = $2 and mailbox = any($3)) order by (owner = $2) desc, lower(name), id",
    [owner, TEAM, sharedAddrs],
  );
  const rows = await q<{ owner: string; mailbox: string; for_new: number | null; for_reply: number | null }>(
    "select owner, mailbox, for_new::int as for_new, for_reply::int as for_reply from signature_defaults where owner = $1 or (owner = $2 and mailbox = any($3))",
    [owner, TEAM, sharedAddrs],
  );
  const mine: SignatureDefaults = {};
  const teamDefaults: SignatureDefaults = {};
  for (const r of rows) (r.owner === TEAM ? teamDefaults : mine)[r.mailbox] = { forNew: r.for_new, forReply: r.for_reply };
  const defaults: SignatureDefaults = {};
  for (const b of mailboxes) {
    const m = mine[b.address];
    const t = teamDefaults[b.address];
    if (m || t) defaults[b.address] = { forNew: m?.forNew ?? t?.forNew ?? null, forReply: m?.forReply ?? t?.forReply ?? null };
  }
  return { ready: true, signatures, defaults, teamDefaults, mailboxes };
}

/** owner is the person's address, or TEAM for a team signature. */
export async function saveSignature(owner: string, s: { id?: number; mailbox: string; name: string; body: string }): Promise<number | null> {
  if (s.id) {
    const r = await q<{ id: number }>("update signatures set name = $1, body = $2 where id = $3 and owner = $4 and mailbox = $5 returning id::int as id", [s.name, s.body, s.id, owner, s.mailbox]);
    return r[0]?.id ?? null;
  }
  const r = await q<{ id: number }>("insert into signatures (owner, mailbox, name, body) values ($1, $2, $3, $4) returning id::int as id", [owner, s.mailbox, s.name, s.body]);
  return r[0]?.id ?? null;
}

/**
 * Sets or clears the defaults of one mailbox, for one person or for the team. A value left undefined is not changed.
 * A person may pick one of their own signatures or a team one; the team default must be a team signature.
 */
export async function setDefaults(owner: string, mailbox: string, d: { forNew?: number | null; forReply?: number | null }) {
  const allowed = new Set(
    (await q<{ id: number }>("select id::int as id from signatures where mailbox = $2 and (owner = $1 or owner = $3)", [owner, mailbox, TEAM])).map((r) => r.id),
  );
  const ok = (v: number | null | undefined) => (v === undefined ? undefined : v !== null && allowed.has(v) ? v : null);
  const forNew = ok(d.forNew);
  const forReply = ok(d.forReply);
  await q("insert into signature_defaults (owner, mailbox) values ($1, $2) on conflict do nothing", [owner, mailbox]);
  if (forNew !== undefined) await q("update signature_defaults set for_new = $3 where owner = $1 and mailbox = $2", [owner, mailbox, forNew]);
  if (forReply !== undefined) await q("update signature_defaults set for_reply = $3 where owner = $1 and mailbox = $2", [owner, mailbox, forReply]);
}

export async function findSignature(id: number): Promise<{ id: number; owner: string; mailbox: string } | null> {
  const r = await q<{ id: number; owner: string; mailbox: string }>("select id::int as id, owner, mailbox from signatures where id = $1", [id]);
  return r[0] ?? null;
}

export async function deleteSignature(id: number) {
  await q("delete from signatures where id = $1", [id]);
}
