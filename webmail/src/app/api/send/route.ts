import { PIN_KEYWORD } from "@/lib/pins";
import nodemailer from "nodemailer";
import MailComposer from "nodemailer/lib/mail-composer";
import { z } from "zod";
import { authed, fail, json } from "@/lib/http";
import { withImap } from "@/lib/imap";
import { folderFor } from "@/lib/folders";
import { config } from "@/lib/config";
import { cleanOutgoing, textToHtml } from "@/lib/mail";
import { boxFor } from "@/lib/shared";
import { hasDb, q } from "@/lib/db";
import { loadUpload, MAX_TOTAL, removeUpload } from "@/lib/uploads";

const Addr = z.string().trim().email().max(254);
const Body = z.object({
  mode: z.enum(["send", "draft", "discard"]).default("send"),
  to: z.array(Addr).max(100).default([]),
  cc: z.array(Addr).max(100).default([]),
  bcc: z.array(Addr).max(100).default([]),
  subject: z.string().max(998).default(""),
  text: z.string().max(2_000_000).default(""),
  /** The formatted body from the composer. Without it the text is sent as written. */
  html: z.string().max(2_000_000).optional(),
  importance: z.enum(["normal", "high", "low"]).default("normal"),
  fromName: z.string().max(200).optional(),
  inReplyTo: z.string().max(998).optional(),
  references: z.array(z.string().max(998)).max(100).optional(),
  replyToUid: z.number().int().positive().optional(),
  replyFolder: z.string().max(300).optional(),
  draftUid: z.number().int().positive().optional(),
  threadKey: z.string().max(300).optional(),
  /**
   * Each attachment is a file uploaded while writing (uploadId, MTD-137; forwarded and reopened-draft
   * attachments are copied into uploads on the server), or small inline data.
   */
  attachments: z
    .array(
      z.object({
        filename: z.string().max(255),
        contentType: z.string().max(200).default("application/octet-stream"),
        data: z.string().optional(),
        uploadId: z.string().max(64).optional(),
      }),
    )
    .max(50)
    .default([]),
});

const MAX_ATTACH = MAX_TOTAL;

export const POST = authed(async (user, req: Request) => {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    const bad = parsed.error.issues.find((i) => ["to", "cc", "bcc"].includes(String(i.path[0])));
    return fail(bad ? "One of the email addresses is not valid." : "The message could not be read.");
  }
  const b = parsed.data;
  // Sending from a shared mailbox needs Send as or Full access; the reply goes out as that address.
  const box = await boxFor(user, req, "sendas");
  const shared = box.shared;
  // Discarding a draft that was saved earlier: remove it from Drafts and stop.
  if (b.mode === "discard") {
    if (b.draftUid) {
      await withImap(box, async (c) => {
        const drafts = await folderFor(c, "drafts");
        const lock = await c.getMailboxLock(drafts);
        try {
          await c.messageDelete(String(b.draftUid), { uid: true });
        } finally {
          lock.release();
        }
      });
    }
    return json({ ok: true, mode: b.mode });
  }
  if (b.mode === "send" && b.to.length + b.cc.length + b.bcc.length === 0) return fail("Add at least one recipient.");

  const files: { filename: string; contentType: string; content: Buffer }[] = [];
  const uploaded: string[] = [];
  for (const a of b.attachments) {
    if (a.uploadId) {
      const up = await loadUpload(user.email, a.uploadId);
      if (!up) return fail(`"${a.filename}" is no longer on the server. Remove it and attach it again.`, 410);
      files.push({ filename: up.meta.filename, contentType: up.meta.contentType, content: up.content });
      uploaded.push(a.uploadId);
    } else if (a.data) {
      files.push({ filename: a.filename, contentType: a.contentType, content: Buffer.from(a.data, "base64") });
    }
  }
  if (files.reduce((s, f) => s + f.content.length, 0) > MAX_ATTACH) return fail("Attachments can be up to 25 MB in total.");

  const from = shared ? { name: shared.name, address: box.email } : b.fromName ? { name: b.fromName, address: user.email } : user.email;
  const sentBy = shared?.options?.sentByLine && b.mode === "send" ? `Sent by ${user.name || user.email}` : "";
  if (sentBy) b.text = `${b.text}\n\n${sentBy}`;
  const bodyHtml = b.html ? cleanOutgoing(b.html) + (sentBy ? `<div><br></div><div>${textToHtml(sentBy)}</div>` : "") : textToHtml(b.text);
  const priority: Record<string, string> = b.importance === "high" ? { Importance: "high", "X-Priority": "1 (Highest)" } : b.importance === "low" ? { Importance: "low", "X-Priority": "5 (Lowest)" } : {};
  const mail = {
    from,
    to: b.to,
    cc: b.cc,
    bcc: b.bcc,
    subject: b.subject,
    text: b.text,
    html: `<div style="font-family:Arial,Helvetica,sans-serif;font-size:12pt;line-height:1.5">${bodyHtml}</div>`,
    inReplyTo: b.inReplyTo,
    references: b.references,
    attachments: files,
    headers: { "X-Mailer": "MailTide by Sentire", ...priority, ...(b.mode === "draft" && !b.html ? { "X-MailTide-Plain": "1" } : {}), ...(shared ? { "X-MailTide-Sent-By": user.email } : {}) },
  };
  const node = new MailComposer(mail).compile() as unknown as { keepBcc: boolean; build: () => Promise<Buffer> };
  // What goes out never carries the Bcc line, so Bcc people stay hidden from everyone else.
  node.keepBcc = false;
  const raw = await node.build();
  // The copy kept in Sent (and a saved draft) keeps its Bcc line, like Outlook, so the sender
  // can still see who was Bcc'd (MTD-132). Same Message-ID: built from the same compiled message.
  node.keepBcc = true;
  const kept = b.bcc.length ? await node.build() : raw;

  if (b.mode === "send") {
    const transport = nodemailer.createTransport({
      host: config.smtpHost,
      port: config.smtpPort,
      secure: config.smtpPort === 465,
      requireTLS: config.smtpPort !== 465,
      auth: { user: box.email, pass: box.password },
    });
    try {
      await transport.sendMail({ envelope: { from: box.email, to: [...b.to, ...b.cc, ...b.bcc] }, raw });
    } catch (e) {
      const err = e as { responseCode?: number; message?: string };
      console.error("[mailtide] send", err.message);
      if (err.responseCode && err.responseCode >= 500) return fail(`The mail server refused the message: ${err.message ?? ""}`.trim(), 422);
      return fail("The message was not sent. Please try again.", 502);
    }
  }

  // Keep a copy in Sent (or save the draft), then tidy up.
  // A saved draft answers with its new id, so the next save (or the send) replaces it instead of adding a copy.
  let savedUid: number | undefined;
  await withImap(box, async (c) => {
    const target = await folderFor(c, b.mode === "send" ? "sent" : "drafts");
    const put = await c.append(target, kept, b.mode === "send" ? ["\\Seen"] : ["\\Seen", "\\Draft"]);
    if (b.mode === "draft" && put && typeof put === "object" && put.uid) savedUid = Number(put.uid);
    if (b.draftUid) {
      const drafts = await folderFor(c, "drafts");
      const lock = await c.getMailboxLock(drafts);
      try {
        // A pinned draft stays pinned when a newer save replaces it (MTD-138).
        const old = savedUid ? await c.fetchOne(String(b.draftUid), { uid: true, flags: true }, { uid: true }) : null;
        if (savedUid && old && old.flags?.has(PIN_KEYWORD)) await c.messageFlagsAdd(String(savedUid), [PIN_KEYWORD], { uid: true });
        await c.messageDelete(String(b.draftUid), { uid: true });
      } finally {
        lock.release();
      }
    }
    if (b.mode === "send" && b.replyToUid && b.replyFolder) {
      const lock = await c.getMailboxLock(b.replyFolder);
      try {
        await c.messageFlagsAdd(String(b.replyToUid), ["\\Answered"], { uid: true });
      } finally {
        lock.release();
      }
    }
  });

  // Team view: remember who replied, and clear their "is replying" status.
  if (shared && b.mode === "send" && b.threadKey && hasDb()) {
    await q(
      "insert into replies (mailbox, thread, member, name, at) values ($1,$2,$3,$4, now()) on conflict (mailbox, thread) do update set member = excluded.member, name = excluded.name, at = now()",
      [box.email, b.threadKey, user.email, user.name || user.email.split("@")[0]],
    ).catch(() => null);
    await q("delete from presence where mailbox = $1 and thread = $2 and member = $3", [box.email, b.threadKey, user.email]).catch(() => null);
  }
  // Sent: the uploaded copies are no longer needed. A draft keeps them for the next save or the send.
  if (b.mode === "send") await Promise.all(uploaded.map((id) => removeUpload(user.email, id).catch(() => undefined)));
  return json({ ok: true, mode: b.mode, draftUid: savedUid });
});
