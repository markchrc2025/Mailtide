import { z } from "zod";
import { MAX_ACCOUNTS, enterAccount, getSession } from "@/lib/session";
import { hasMailcow, mailcow } from "@/lib/mailcow";
import { verifyLogin } from "@/lib/imap";
import { fail, json } from "@/lib/http";
import { hasDb, q } from "@/lib/db";
import { FREE_LIMIT, NEW_DAYS, setLimit } from "@/lib/personal";
import { forgetMustChange, mustChangePassword } from "@/lib/mustchange";

const Body = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(1).max(512),
  remember: z.boolean().optional(),
});

// Simple in-memory brake on password guessing: 8 tries per 10 minutes per address.
const g = globalThis as unknown as { __mtTries?: Map<string, number[]> };
const tries: Map<string, number[]> = (g.__mtTries ??= new Map());

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail("Enter your email address and password.");
  const { email, password, remember } = parsed.data;

  const now = Date.now();
  const recent = (tries.get(email) ?? []).filter((t) => now - t < 10 * 60_000);
  if (recent.length >= 8) return fail("Too many attempts. Wait 10 minutes and try again.", 429);
  // The same brake per visitor address, so one visitor cannot guess across many mailboxes.
  // The mail server no longer blocks guesses that come through this app, so this is the only brake.
  const ip = `ip:${(req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "unknown"}`;
  const fromIp = (tries.get(ip) ?? []).filter((t) => now - t < 10 * 60_000);
  if (fromIp.length >= 20) return fail("Too many attempts. Wait 10 minutes and try again.", 429);

  let ok = false;
  try {
    ok = await verifyLogin({ email, password });
  } catch (e) {
    console.error("[mailtide] login", (e as Error).message);
    return fail("We could not reach the mail server. Please try again in a minute.", 502);
  }
  if (!ok) {
    recent.push(now);
    tries.set(email, recent);
    fromIp.push(now);
    tries.set(ip, fromIp);
    // Keep the table small: drop addresses whose attempts have all expired.
    if (tries.size > 5000) for (const [k, v] of tries) if (!v.some((t) => now - t < 10 * 60_000)) tries.delete(k);
    return fail("That email address or password is not right.", 401);
  }
  tries.delete(email);

  // Adding an account keeps the others signed in (Pick an account, MTD-116).
  const before = await getSession();
  const session = await getSession(!!remember || !!before.remember);
  session.remember = !!remember || !!before.remember;
  // The mailbox's display name, for Pick an account.
  const name = hasMailcow() ? ((await mailcow.mailbox(email).catch(() => null))?.name || undefined) : undefined;
  if (!enterAccount(session, email, password, name)) return fail(`This browser keeps up to ${MAX_ACCOUNTS} accounts. Forget one in Pick an account first.`, 409);
  await session.save();
  // A personal account's first-week sending limit ends after 7 days (checked at sign-in).
  if (hasDb()) {
    try {
      const r = await q<{ email: string }>(
        `update personal_accounts set limit_stage = 'standard'
          where email = $1 and limit_stage = 'new' and status = 'active' and created_at < now() - ($2 || ' days')::interval
        returning email`,
        [email, String(NEW_DAYS)],
      );
      if (r.length) await setLimit(email, FREE_LIMIT);
    } catch (e) {
      console.error("[mailtide] limit", (e as Error).message);
    }
  }
  forgetMustChange(email);
  return json({ ok: true, email, mustChange: await mustChangePassword(email) });
}
