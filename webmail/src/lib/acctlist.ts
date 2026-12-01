// The accounts a browser keeps (Pick an account, MTD-116). Free of imports so the test runner can load it.
type Acct = { email: string; password?: string; name?: string };
type S = { email?: string; password?: string; name?: string; accounts?: Acct[] };
type MailSession = S;

export const MAX_ACCOUNTS = 5;
export type KnownAccount = { email: string; name?: string; signedIn: boolean; active: boolean };

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** The accounts this browser knows, for Pick an account. */
export function knownAccounts(s: MailSession): KnownAccount[] {
  return (s.accounts ?? []).map((a) => ({ email: a.email, name: a.name, signedIn: !!a.password, active: !!s.email && same(a.email, s.email) && !!s.password }));
}

/** Signs an account in and makes it the one in use. False when the list is full and the account is new. */
export function enterAccount(s: MailSession, email: string, password: string, name?: string): boolean {
  const list = s.accounts ?? [];
  const i = list.findIndex((a) => same(a.email, email));
  if (i < 0 && list.length >= MAX_ACCOUNTS) return false;
  const entry = { email, password, name: name ?? list[i]?.name };
  s.accounts = i < 0 ? [...list, entry] : list.map((a, j) => (j === i ? entry : a));
  s.email = email;
  s.password = password;
  s.name = entry.name;
  return true;
}

/** Signs out the account in use (it stays known, signed out) and moves to the next signed-in one, if any. */
export function signOutCurrent(s: MailSession): string | null {
  const cur = s.email;
  s.accounts = (s.accounts ?? []).map((a) => (cur && same(a.email, cur) ? { email: a.email, name: a.name } : a));
  const next = s.accounts.find((a) => a.password);
  s.email = next?.email;
  s.password = next?.password;
  s.name = next?.name;
  return next?.email ?? null;
}

/** Removes an account from this browser altogether. */
export function forgetAccount(s: MailSession, email: string) {
  if (s.email && same(s.email, email)) signOutCurrent(s);
  s.accounts = (s.accounts ?? []).filter((a) => !same(a.email, email));
}

/** The account in use got a new password (Settings, Account, Password). */
export function setCurrentPassword(s: MailSession, password: string) {
  s.password = password;
  s.accounts = (s.accounts ?? []).map((a) => (s.email && same(a.email, s.email) ? { ...a, password } : a));
}
