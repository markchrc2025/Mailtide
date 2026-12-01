import { z } from "zod";
import { fail, json } from "@/lib/http";
import { forgetAccount, getSession, knownAccounts, signOutCurrent } from "@/lib/session";
import { verifyLogin } from "@/lib/imap";

export const dynamic = "force-dynamic";

/** The accounts this browser knows (Pick an account). Works signed in or not. */
export async function GET() {
  return json({ accounts: knownAccounts(await getSession()) });
}

const Body = z.object({
  action: z.enum(["switch", "signout", "signoutAll", "forget"]),
  email: z.string().trim().toLowerCase().email().max(254).optional(),
});

/**
 * switch: use another signed-in account (no password); signout: sign out one account (it stays known);
 * signoutAll: sign out every account; forget: remove an account from this browser.
 */
export async function POST(req: Request) {
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return fail("That is not a valid request.");
  const { action, email } = p.data;
  const s = await getSession();
  const list = s.accounts ?? [];
  const hit = email ? list.find((a) => a.email.toLowerCase() === email) : undefined;

  if (action === "switch") {
    if (!hit) return fail("That account isn't in this browser.", 404);
    if (!hit.password) return json({ ok: false, needPassword: true, email: hit.email });
    let ok = false;
    try {
      ok = await verifyLogin({ email: hit.email, password: hit.password });
    } catch {
      return fail("We could not reach the mail server. Please try again in a minute.", 502);
    }
    if (!ok) {
      // Its password was changed elsewhere: keep the account, signed out.
      s.accounts = list.map((a) => (a === hit ? { email: a.email, name: a.name } : a));
      if (s.email?.toLowerCase() === hit.email.toLowerCase()) signOutCurrent(s);
      await s.save();
      return json({ ok: false, needPassword: true, email: hit.email });
    }
    s.email = hit.email;
    s.password = hit.password;
    s.name = hit.name;
    await s.save();
    return json({ ok: true });
  }
  if (action === "signout") {
    if (hit && (!s.email || hit.email.toLowerCase() !== s.email.toLowerCase())) {
      s.accounts = list.map((a) => (a === hit ? { email: a.email, name: a.name } : a));
    } else {
      signOutCurrent(s);
    }
    await s.save();
    return json({ ok: true, next: s.email ?? null });
  }
  if (action === "signoutAll") {
    s.accounts = list.map((a) => ({ email: a.email, name: a.name }));
    s.email = s.password = s.name = undefined;
    await s.save();
    return json({ ok: true, next: null });
  }
  if (!hit) return fail("That account isn't in this browser.", 404);
  forgetAccount(s, hit.email);
  await s.save();
  return json({ ok: true, next: s.email ?? null });
}
