import { boxFor } from "@/lib/shared";
import { simpleParser } from "mailparser";
import type { FetchMessageObject, MessageAddressObject } from "imapflow";
import { authed, json } from "@/lib/http";
import { withFolder } from "@/lib/imap";
import { snippetOf } from "@/lib/mail";
import { groupRows, type ListRow } from "@/lib/thread";
import { PIN_KEYWORD, pinnedFirst, splitPins } from "@/lib/pins";

export const dynamic = "force-dynamic";
const PAGE = 40;

function addr(list?: MessageAddressObject[]) {
  return (list ?? []).map((a) => ({ name: a.name || "", address: a.address || "" }));
}

function hasAttachments(node: FetchMessageObject["bodyStructure"]): boolean {
  if (!node) return false;
  if (node.disposition === "attachment") return true;
  return (node.childNodes ?? []).some(hasAttachments);
}

export const GET = authed(async (user, req: Request) => {
  const box = await boxFor(user, req, "read");
  const url = new URL(req.url);
  const folder = url.searchParams.get("folder") || "INBOX";
  const page = Math.max(1, Number(url.searchParams.get("page") || 1));
  const q = (url.searchParams.get("q") || "").trim().slice(0, 200);
  const unreadOnly = url.searchParams.get("unread") === "1";
  // Drafts are listed one by one; everything else folds into conversations.
  const grouped = url.searchParams.get("group") !== "0";

  const result = await withFolder(box, folder, async (c) => {
    const exists = typeof c.mailbox === "object" ? c.mailbox.exists : 0;
    let uids: number[];
    if (q || unreadOnly) {
      const criteria: Record<string, unknown> = {};
      if (q) criteria.or = [{ subject: q }, { from: q }, { to: q }, { body: q }];
      if (unreadOnly) criteria.seen = false;
      uids = ((await c.search(criteria, { uid: true })) || []).sort((a, b) => b - a);
    } else {
      uids = ((await c.search({ all: true }, { uid: true })) || []).sort((a, b) => b - a);
    }
    const total = uids.length;
    // Pinned emails lead page 1 of a folder. Search results keep their normal order.
    let pins: number[] = [];
    let rest = uids;
    const mb = c.mailbox;
    // Without this check imapflow would drop an unknown keyword from the search and answer with every email.
    const canPin = typeof mb === "object" && (!mb.permanentFlags || mb.permanentFlags.has("\\*") || mb.permanentFlags.has(PIN_KEYWORD) || mb.flags.has(PIN_KEYWORD));
    if (!q && uids.length && canPin) ({ pins, rest } = splitPins(uids, (await c.search({ keyword: PIN_KEYWORD }, { uid: true })) || []));
    const slice = [...(page === 1 ? pins : []), ...rest.slice((page - 1) * PAGE, page * PAGE)];
    if (!slice.length) return { total, pinned: pins.length, exists, messages: [] };

    const rows: Array<ListRow & Record<string, unknown>> = [];
    for await (const m of c.fetch(
      slice,
      { uid: true, flags: true, envelope: true, internalDate: true, size: true, bodyStructure: true, source: { start: 0, maxLength: 6144 } },
      { uid: true },
    )) {
      let snippet = "";
      try {
        if (m.source) {
          const parsed = await simpleParser(m.source, { skipHtmlToText: false, skipImageLinks: true });
          snippet = snippetOf(parsed.text || "");
        }
      } catch {
        /* a cut-off message part is fine; leave the snippet empty */
      }
      rows.push({
        uid: m.uid,
        subject: m.envelope?.subject || "(no subject)",
        from: addr(m.envelope?.from),
        to: addr(m.envelope?.to),
        date: (m.envelope?.date || m.internalDate || new Date()).toString(),
        seen: m.flags?.has("\\Seen") ?? false,
        flagged: m.flags?.has("\\Flagged") ?? false,
        pinned: m.flags?.has(PIN_KEYWORD) ?? false,
        answered: m.flags?.has("\\Answered") ?? false,
        // Categories are IMAP keywords starting with MT_ (Settings, Account, Categories).
        cats: [...(m.flags ?? [])].filter((f) => f.startsWith("MT_")),
        attachments: hasAttachments(m.bodyStructure),
        size: m.size,
        snippet,
        messageId: m.envelope?.messageId || null,
        inReplyTo: m.envelope?.inReplyTo || null,
      });
    }
    rows.sort((a, b) => b.uid - a.uid);
    const folded = grouped ? groupRows(rows) : rows.map((r) => ({ ...r, uids: [r.uid], count: 1, members: [r] }));
    const list = q ? folded : pinnedFirst(folded);
    // Members are the emails inside a conversation row, newest first, for the expand arrow.
    const slim = (m: (typeof rows)[number]) => ({ uid: m.uid, from: m.from, date: m.date, seen: m.seen, snippet: m.snippet, subject: m.subject });
    return {
      total,
      pinned: pins.length,
      exists,
      messages: list.map(({ messageId: _m, inReplyTo: _r, members, ...r }) => ({
        ...r,
        // A stable key for the conversation: its oldest email in this folder.
        key: `${folder}:${Math.min(...r.uids)}`,
        members: members.length > 1 ? members.map(slim) : undefined,
      })),
    };
  });

  return json({ folder, page, pageSize: PAGE, ...result });
});
