import { z } from "zod";
import { authed, fail, json } from "@/lib/http";
import { hasMailcow, mailcow } from "@/lib/mailcow";
import { withImap, withFolder } from "@/lib/imap";
import { folderRole } from "@/lib/mail";

export const dynamic = "force-dynamic";

/** Storage used by the mailbox, and each folder's size and number of emails. */
export const GET = authed(async (user) => {
  const m = hasMailcow() ? await mailcow.mailbox(user.email.toLowerCase()).catch(() => null) : null;
  const folders = await withImap(user, async (c) => {
    const out: { path: string; name: string; role: string; size: number; count: number }[] = [];
    for (const f of await c.list()) {
      if (f.flags?.has("\\Noselect")) continue;
      const lock = await c.getMailboxLock(f.path);
      try {
        const count = typeof c.mailbox === "object" ? c.mailbox.exists : 0;
        let size = 0;
        if (count > 0) for await (const x of c.fetch("1:*", { size: true })) size += x.size || 0;
        out.push({ path: f.path, name: f.name, role: folderRole(f.path, f.specialUse), size, count });
      } finally {
        lock.release();
      }
    }
    return out.sort((a, b) => b.size - a.size);
  });
  return json({ quota: Number(m?.quota) || 0, used: Number(m?.quota_used) || folders.reduce((s, f) => s + f.size, 0), folders });
});

const Empty = z.object({ folder: z.string().min(1).max(300), confirm: z.string().max(300) });

/** Deletes every email in a folder for good. The person types the folder's name to confirm. */
export const POST = authed(async (user, req: Request) => {
  const p = Empty.safeParse(await req.json().catch(() => null));
  if (!p.success) return fail("Choose a folder.");
  const { folder, confirm } = p.data;
  const name = folder.split(/[/.]/).pop() || folder;
  if (confirm.trim().toLowerCase() !== name.toLowerCase()) return fail(`Type ${name} to confirm.`);
  const removed = await withFolder(user, folder, async (c) => {
    const n = typeof c.mailbox === "object" ? c.mailbox.exists : 0;
    if (n > 0) await c.messageDelete("1:*");
    return n;
  });
  return json({ ok: true, removed });
});
