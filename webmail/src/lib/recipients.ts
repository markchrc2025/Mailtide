/** Pure helpers for the recipient line and details under a message's sender (MTD-130). */
export type Addr = { name: string; address: string };

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** "me" for the signed-in mailbox, otherwise the name, otherwise the part before @. */
export function shortName(a: Addr, me: string): string {
  if (me && same(a.address, me)) return "me";
  return a.name?.trim() || a.address.split("@")[0] || a.address;
}

/**
 * The folded line: "To: me, Nica  Cc: Paulo, +2". At most `max` names in all;
 * the rest become "+N" on the last part shown.
 */
export function foldedLine(to: Addr[], cc: Addr[], me: string, max = 3): string {
  const parts: string[] = [];
  let left = max;
  const take = (label: string, list: Addr[]) => {
    if (!list.length) return;
    const shown = list.slice(0, Math.max(0, left)).map((a) => shortName(a, me));
    left -= shown.length;
    const more = list.length - shown.length;
    if (!shown.length) {
      parts.push(`${label}: +${more}`);
      return;
    }
    parts.push(`${label}: ${shown.join(", ")}${more > 0 ? `, +${more}` : ""}`);
  };
  take("To", to);
  take("Cc", cc);
  return parts.join("   ") || "To: undisclosed recipients";
}

/**
 * When the mailbox is not in To, Cc or Bcc, says how the email reached it.
 * deliveredTo is every Delivered-To header, newest (top) first.
 */
export function deliveredNote(m: { from?: Addr[]; to: Addr[]; cc: Addr[]; bcc?: Addr[] }, deliveredTo: string[], me: string): string | null {
  if (!me) return null;
  // An email this mailbox sent (Sent, Drafts) was never delivered to it (MTD-132).
  if ((m.from || []).some((a) => same(a.address, me))) return null;
  const listed = [...m.to, ...m.cc, ...(m.bcc || [])].some((a) => same(a.address, me));
  if (listed) return null;
  const via = deliveredTo.map((d) => d.trim()).find((d) => d && !same(d, me));
  if (via) return `${me} (forwarded from ${via})`;
  return `${me} (you were not in To or Cc: sent to you as Bcc or through a group)`;
}

/** Reply to is shown only when it is not just the sender again. */
export function replyToDiffers(from: Addr[], replyTo: Addr[]): boolean {
  if (!replyTo.length) return false;
  return !replyTo.every((r) => from.some((f) => same(f.address, r.address)));
}

/** Splits "Paulo Riosa" into first and last for a new contact. */
export function splitName(name: string): { first: string; last: string } {
  const n = name.trim().replace(/\s+/g, " ");
  if (!n) return { first: "", last: "" };
  const i = n.lastIndexOf(" ");
  return i < 0 ? { first: n, last: "" } : { first: n.slice(0, i), last: n.slice(i + 1) };
}
