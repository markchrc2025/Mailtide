import { randomBytes } from "node:crypto";
import { z } from "zod";
import { fail, json } from "@/lib/http";
import { hasDb, q } from "@/lib/db";
import { hasMailcow, mailcow, MailcowError } from "@/lib/mailcow";
import { audit, isSharedDomain } from "@/lib/org";
import { FREE_QUOTA_MB, NEW_LIMIT, localProblem, setLimit, setSending, signupDomain, signupOpen, systemMailer } from "@/lib/personal";

export const dynamic = "force-dynamic";

const APP_URL = (process.env.APP_URL || "https://mailtide.sentire.solutions").replace(/\/$/, "");

/** Public: whether sign-up is open, and for which domain. */
export async function GET() {
  return json({ open: signupOpen() && hasDb() && hasMailcow(), domain: signupDomain() });
}

const Body = z.object({
  name: z.string().trim().min(2).max(80),
  local: z.string().trim().toLowerCase(),
  password: z.string().min(12).max(128),
  recovery: z.string().trim().toLowerCase().email().max(254),
});

// Brake on mass sign-ups: 3 per visitor address per day (in memory; the app runs as one instance).
const g = globalThis as unknown as { __mtSignups?: Map<string, number[]> };
const tries: Map<string, number[]> = (g.__mtSignups ??= new Map());
const DAY = 24 * 60 * 60_000;

export async function POST(req: Request) {
  if (!signupOpen() || !hasDb() || !hasMailcow()) return fail("Sign-ups are not open yet.", 403);
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) {
    const f = p.error.issues[0]?.path[0];
    return fail(f === "password" ? "Use a password of at least 12 characters." : f === "recovery" ? "Type a recovery email you can open." : "Fill in your name and the address you want.");
  }
  const { name, local, password, recovery } = p.data;
  const problem = localProblem(local);
  if (problem) return fail(problem);
  const domain = signupDomain();
  const email = `${local}@${domain}`;
  if (isSharedDomain(recovery.split("@")[1] || "")) return fail("Use a recovery email outside MailTide's free domain, for example your Gmail.");
  if (password.toLowerCase().includes(local.replace(/\./g, ""))) return fail("Don't use your address in your password.");

  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "unknown";
  const now = Date.now();
  const recent = (tries.get(ip) ?? []).filter((t) => now - t < DAY);
  if (recent.length >= 3) return fail("Too many sign-ups from this connection today. Try again tomorrow.", 429);

  try {
    const used = await q("select 1 from personal_accounts where lower(recovery_email) = $1", [recovery]);
    if (used.length) return fail("That recovery email already has a MailTide mailbox. Sign in instead.", 409);
    const taken = (await mailcow.mailboxes(domain)).some((m) => m.username.toLowerCase() === email);
    if (taken) return fail("That address is taken. Choose another.", 409);

    await mailcow.addMailbox({ local_part: local, domain, name, password, quotaMb: FREE_QUOTA_MB });
    // Receive-only until the recovery email is confirmed; new accounts send little for 7 days.
    await setSending(email, false);
    await setLimit(email, NEW_LIMIT);
    const token = randomBytes(24).toString("base64url");
    await q("insert into personal_accounts (email, name, recovery_email, confirm_token, created_ip) values ($1,$2,$3,$4,$5)", [email, name, recovery, token, ip]);
    recent.push(now);
    tries.set(ip, recent);
    await audit("platform", email, "Accounts", "Signed up for a personal mailbox", { recovery });

    const link = `${APP_URL}/api/signup/confirm?t=${token}`;
    const { from, transport } = systemMailer();
    await transport.sendMail({
      from,
      to: recovery,
      subject: "Confirm your MailTide recovery email",
      text: [
        `Hi ${name},`,
        ``,
        `Your MailTide mailbox ${email} is ready and can receive mail.`,
        `Open this link to confirm this recovery email and start sending:`,
        link,
        ``,
        `If you did not sign up, ignore this email.`,
      ].join("\n"),
      headers: { "X-Mailer": "MailTide by Sentire" },
    });
    return json({ ok: true, email });
  } catch (e) {
    console.error("[mailtide] signup", (e as Error).message);
    if (e instanceof MailcowError) return fail("We could not create the mailbox. Please try again in a minute.", 502);
    return fail("Something went wrong. Please try again in a minute.", 500);
  }
}
