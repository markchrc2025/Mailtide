import { z } from "zod";
import MailComposer from "nodemailer/lib/mail-composer";
import { authed, fail, json } from "@/lib/http";
import { withImap, withFolder } from "@/lib/imap";
import type { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";

export const dynamic = "force-dynamic";

// Templates are emails kept in the mailbox's Templates folder, so other mail apps see them too.
async function templatesFolder(c: ImapFlow): Promise<string> {
  const hit = (await c.list()).find((f) => f.name.toLowerCase() === "templates" || f.path.toLowerCase() === "templates");
  if (hit) return hit.path;
  await c.mailboxCreate("Templates");
  return "Templates";
}

export const GET = authed(async (user, req: Request) => {
  const folder = await withImap(user, templatesFolder);
  // One template's text, for "Insert template" in a new email.
  const one = Number(new URL(req.url).searchParams.get("uid"));
  if (Number.isInteger(one) && one > 0) {
    const t = await withFolder(user, folder, async (c) => {
      const m = await c.fetchOne(String(one), { uid: true, source: true }, { uid: true });
      if (!m || !m.source) return null;
      const parsed = await simpleParser(m.source);
      return { subject: parsed.subject || "", text: parsed.text || "" };
    });
    return t ? json(t) : fail("That template is gone.", 404);
  }
  const items = await withFolder(user, folder, async (c) => {
    const out: { uid: number; subject: string; preview: string }[] = [];
    if (typeof c.mailbox === "object" && c.mailbox.exists > 0)
      for await (const m of c.fetch("1:*", { uid: true, envelope: true, source: true })) {
        const parsed = m.source ? await simpleParser(m.source).catch(() => null) : null;
        const body = (parsed?.text || "").replace(/\s+/g, " ").trim();
        out.push({ uid: m.uid, subject: m.envelope?.subject || "(no subject)", preview: body.slice(0, 140) });
      }
    return out.reverse();
  });
  return json({ folder, templates: items });
});

const Add = z.object({ subject: z.string().trim().min(1, "Give the template a subject.").max(200), body: z.string().max(20000).refine((s) => s.trim().length > 0, "Write the template text.") });

export const POST = authed(async (user, req: Request) => {
  const p = Add.safeParse(await req.json().catch(() => null));
  if (!p.success) return fail(p.error.issues[0]?.message || "Check the template.");
  const raw = await new MailComposer({ from: user.email, subject: p.data.subject, text: p.data.body }).compile().build();
  await withImap(user, async (c) => {
    const folder = await templatesFolder(c);
    await c.append(folder, raw, ["\\Seen"]);
  });
  return json({ ok: true });
});

export const DELETE = authed(async (user, req: Request) => {
  const uid = Number(new URL(req.url).searchParams.get("uid"));
  if (!Number.isInteger(uid) || uid <= 0) return fail("Choose a template.");
  const folder = await withImap(user, templatesFolder);
  await withFolder(user, folder, (c) => c.messageDelete(String(uid), { uid: true }));
  return json({ ok: true });
});
