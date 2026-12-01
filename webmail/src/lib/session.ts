import { getIronSession, type SessionOptions } from "iron-session";
import { cookies } from "next/headers";
import { sessionSecret } from "./config";
import { mustChangePassword } from "./mustchange";

// The session cookie is sealed and encrypted (iron-session, AES-256).
// It holds the mailbox credentials so the server can open IMAP/SMTP
// on each request; the browser can never read them.
export type MailSession = {
  email?: string;
  password?: string;
  name?: string;
  remember?: boolean;
  /**
   * Every account this browser knows (MTD-116, Pick an account), at most MAX_ACCOUNTS.
   * Signed-in accounts keep their password here (sealed like the rest of the cookie);
   * signed-out ones keep only the address. email/password above are the account in use.
   */
  accounts?: { email: string; password?: string; name?: string }[];
};

export { MAX_ACCOUNTS, enterAccount, forgetAccount, knownAccounts, setCurrentPassword, signOutCurrent, type KnownAccount } from "./acctlist.ts";

export function sessionOptions(remember = false): SessionOptions {
  return {
    password: sessionSecret(),
    cookieName: "mailtide_session",
    ttl: remember ? 60 * 60 * 24 * 30 : 60 * 60 * 12,
    cookieOptions: {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
    },
  };
}

export async function getSession(remember?: boolean) {
  // A session keeps the lifetime it was started with ("Keep me signed in") when it is saved again.
  const jar = await cookies();
  if (remember === undefined) {
    const peek = await getIronSession<MailSession>(jar, sessionOptions(false));
    remember = !!peek.remember;
  }
  const s = await getIronSession<MailSession>(jar, sessionOptions(remember));
  // Sessions from before account picking hold one account only.
  if (s.email && s.password && !s.accounts) s.accounts = [{ email: s.email, password: s.password, name: s.name }];
  return s;
}


/**
 * The signed-in person, or null. While their password is temporary ("must change"),
 * only the set-your-password screen may use the session (allowPending).
 */
export async function requireUser(opts: { allowPending?: boolean } = {}): Promise<{ email: string; password: string; name?: string; pending?: boolean } | null> {
  const s = await getSession();
  if (!s.email || !s.password) return null;
  const pending = await mustChangePassword(s.email);
  if (pending && !opts.allowPending) return null;
  return { email: s.email, password: s.password, name: s.name, pending };
}

/** Signed in but still on a temporary password. */
export async function pendingPassword(): Promise<boolean> {
  const u = await requireUser({ allowPending: true });
  return !!u?.pending;
}
