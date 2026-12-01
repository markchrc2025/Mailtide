import { authed, json } from "@/lib/http";
import { listContacts } from "@/lib/dav";
import { hasMailcow, mailcow } from "@/lib/mailcow";
import { orgOf } from "@/lib/org";
import { sharedFor } from "@/lib/shared";
import { withImap } from "@/lib/imap";
import { folderFor } from "@/lib/folders";
import { mergeSuggestions, type Suggestion } from "@/lib/compose";

export const dynamic = "force-dynamic";

const RECENT = 150;
type Creds = { email: string; password: string };

async function fromContacts(user: Creds): Promise<Suggestion[]> {
  const list = await listContacts(user);
  return list.flatMap((c) => c.emails.map((e) => ({ name: c.name, address: e.value, source: "contact" as const })));
}

/** People in the same organization. Mailboxes that are switched off are left out. */
async function fromOrg(user: Creds): Promise<Suggestion[]> {
  if (!hasMailcow()) return [];
  const out: Suggestion[] = [];
  const org = await orgOf(user.email);
  if (!org) return out; // personal accounts never see a directory
  for (const d of org.domains) {
    const boxes = await mailcow.mailboxes(d).catch(() => []);
    for (const b of boxes) if (String(b.active) === "1") out.push({ name: b.name || "", address: b.username, source: "org" });
  }
  return out;
}

async function fromShared(user: Creds): Promise<Suggestion[]> {
  return (await sharedFor(user.email)).map((s) => ({ name: s.name, address: s.address, source: "shared" as const }));
}

/** People this person wrote to lately: the To and Cc of the newest emails in Sent. */
async function fromSent(user: Creds): Promise<Suggestion[]> {
  return withImap(user, async (c) => {
    const sent = await folderFor(c, "sent");
    const lock = await c.getMailboxLock(sent);
    try {
      const exists = typeof c.mailbox === "object" ? c.mailbox.exists : 0;
      if (!exists) return [];
      const seen = new Map<string, Suggestion>();
      for await (const m of c.fetch(`${Math.max(1, exists - RECENT + 1)}:*`, { envelope: true })) {
        for (const a of [...(m.envelope?.to || []), ...(m.envelope?.cc || [])]) {
          if (a.address) seen.set(a.address.toLowerCase(), { name: a.name || "", address: a.address, source: "recent" });
        }
      }
      return [...seen.values()];
    } finally {
      lock.release();
    }
  });
}

/** Everyone the composer can suggest. One source failing does not hide the others. */
export const GET = authed(async (user) => {
  const lists = await Promise.all([fromContacts(user), fromShared(user), fromOrg(user), fromSent(user)].map((p) => p.catch(() => [] as Suggestion[])));
  return json({ people: mergeSuggestions(lists) });
});
