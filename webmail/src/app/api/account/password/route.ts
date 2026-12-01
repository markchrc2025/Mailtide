import { z } from "zod";
import { fail, json } from "@/lib/http";
import { getSession, requireUser, setCurrentPassword, signOutCurrent } from "@/lib/session";
import { verifyLogin } from "@/lib/imap";
import { hasMailcow, mailcow, MailcowError } from "@/lib/mailcow";
import { forgetMustChange } from "@/lib/mustchange";
import { audit, orgOf } from "@/lib/org";
import { passwordProblem } from "@/lib/pwrule";

export const dynamic = "force-dynamic";

const Body = z.object({
  current: z.string().max(512).optional(),
  next: z.string().max(512),
  again: z.string().max(512),
});

// Brake on guessing the current password: 5 wrong tries per 10 minutes per mailbox.
const g = globalThis as unknown as { __mtPwTries?: Map<string, number[]> };
const tries: Map<string, number[]> = (g.__mtPwTries ??= new Map());

/** The signed-in person changes their own password. While it is temporary, the current one is not asked again. */
export async function POST(req: Request) {
  const user = await requireUser({ allowPending: true });
  if (!user) return fail("Please sign in again.", 401);
  if (!hasMailcow()) return fail("Password changes are not available right now. Please try again later.", 503);
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return fail("Fill in the password fields.");
  const { current, next, again } = p.data;

  if (!user.pending) {
    const now = Date.now();
    const recent = (tries.get(user.email) ?? []).filter((t) => now - t < 10 * 60_000);
    if (recent.length >= 5) return fail("Too many attempts. Wait 10 minutes and try again.", 429);
    if (!current || current !== user.password) {
      recent.push(now);
      tries.set(user.email, recent);
      return fail("That current password is not right.", 400);
    }
    tries.delete(user.email);
  }
  const problem = passwordProblem(next, user.password, again);
  if (problem) return fail(problem);

  try {
    await mailcow.setOwnPassword(user.email, next);
  } catch (e) {
    const m = e instanceof MailcowError ? e.message.replace(/^mailcow:\s*/, "") : "";
    console.error("[mailtide] password", (e as Error).message);
    return fail(m ? `The mail server refused that password: ${m}` : "The mail server did not answer. Please try again.", 502);
  }
  forgetMustChange(user.email);
  // Keep this browser signed in with the new password.
  let ok = false;
  try {
    ok = await verifyLogin({ email: user.email, password: next });
  } catch {
    ok = false;
  }
  const s = await getSession();
  if (ok) setCurrentPassword(s, next);
  else signOutCurrent(s);
  await s.save();
  const org = await orgOf(user.email);
  if (org) await audit(org.id, user.email, "Mailboxes", user.pending ? "Temporary password replaced by the user" : "Password changed by the user");
  return json({ ok: true, signedIn: ok });
}
