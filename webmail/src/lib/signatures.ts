// Email signatures, kept in MailTide's own database. Each person keeps their own set
// for their mailbox and for every shared mailbox they may send from.
import { hasDb, q } from "./db";
import { sharedFor } from "./shared";
import type { Signature, SignatureData, SignatureDefaults } from "./compose";

export type SenderBox = { address: string; label: string; shared: boolean };

/** The addresses this person can send from: their own, then shared mailboxes with Send as or Full access. */
export async function senderBoxes(email: string): Promise<SenderBox[]> {
  const me = email.toLowerCase();
  const shared = await sharedFor(me).catch(() => []);
  return [
    { address: me, label: me, shared: false },
    ...shared.filter((s) => s.access !== "read").map((s) => ({ address: s.address.toLowerCase(), label: `${s.name} (${s.address})`, shared: true })),
  ];
}

export async function signatureData(email: string): Promise<SignatureData> {
  if (!hasDb()) return { ready: false, signatures: [], defaults: {} };
  const owner = email.toLowerCase();
  const signatures = await q<Signature>("select id::int as id, mailbox, name, body from signatures where owner = $1 order by lower(name), id", [owner]);
  const rows = await q<{ mailbox: string; for_new: number | null; for_reply: number | null }>(
    "select mailbox, for_new::int as for_new, for_reply::int as for_reply from signature_defaults where owner = $1",
    [owner],
  );
  const defaults: SignatureDefaults = {};
  for (const r of rows) defaults[r.mailbox] = { forNew: r.for_new, forReply: r.for_reply };
  return { ready: true, signatures, defaults };
}

export async function saveSignature(email: string, s: { id?: number; mailbox: string; name: string; body: string }): Promise<number | null> {
  const owner = email.toLowerCase();
  if (s.id) {
    const r = await q<{ id: number }>("update signatures set name = $1, body = $2 where id = $3 and owner = $4 and mailbox = $5 returning id::int as id", [s.name, s.body, s.id, owner, s.mailbox]);
    return r[0]?.id ?? null;
  }
  const r = await q<{ id: number }>("insert into signatures (owner, mailbox, name, body) values ($1, $2, $3, $4) returning id::int as id", [owner, s.mailbox, s.name, s.body]);
  return r[0]?.id ?? null;
}

/** Sets or clears the defaults of one mailbox. A value left undefined is not changed. */
export async function setDefaults(email: string, mailbox: string, d: { forNew?: number | null; forReply?: number | null }) {
  const owner = email.toLowerCase();
  // Only this person's signatures for this mailbox can be a default.
  const own = new Set((await q<{ id: number }>("select id::int as id from signatures where owner = $1 and mailbox = $2", [owner, mailbox])).map((r) => r.id));
  const ok = (v: number | null | undefined) => (v === undefined ? undefined : v !== null && own.has(v) ? v : null);
  const forNew = ok(d.forNew);
  const forReply = ok(d.forReply);
  await q("insert into signature_defaults (owner, mailbox) values ($1, $2) on conflict do nothing", [owner, mailbox]);
  if (forNew !== undefined) await q("update signature_defaults set for_new = $3 where owner = $1 and mailbox = $2", [owner, mailbox, forNew]);
  if (forReply !== undefined) await q("update signature_defaults set for_reply = $3 where owner = $1 and mailbox = $2", [owner, mailbox, forReply]);
}

export async function deleteSignature(email: string, id: number): Promise<boolean> {
  const r = await q<{ id: number }>("delete from signatures where id = $1 and owner = $2 returning id::int as id", [id, email.toLowerCase()]);
  return r.length > 0;
}
