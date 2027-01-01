// Which domains can be connected (no imports, so tests can load it).

/** Endings that belong to registries, not to one owner. A domain must have one label of its own in front. */
export const SUFFIXES = new Set([
  "com", "net", "org", "info", "biz", "io", "co", "app", "dev", "ph", "asia", "xyz", "online", "store", "tech", "site",
  "com.ph", "net.ph", "org.ph", "edu.ph", "gov.ph", "mil.ph", "ngo.ph", "co.uk", "org.uk", "ac.uk", "com.au", "net.au",
  "org.au", "com.sg", "edu.sg", "co.jp", "co.kr", "com.my", "co.id", "co.th", "com.hk", "co.nz", "com.br", "co.in", "us", "uk", "eu",
]);

export const DOMAIN_RE = /^(?!-)[a-z0-9-]{1,63}(?<!-)(\.(?!-)[a-z0-9-]{1,63}(?<!-))+$/;

/** Why a domain cannot be connected (shape only), or null. Ownership and "already on MailTide" are checked on the server. */
export function domainShapeProblem(domain: string, shared: string[], sentire: string[]): string | null {
  const d = domain.trim().toLowerCase().replace(/\.$/, "");
  if (!DOMAIN_RE.test(d) || d.length > 253) return "Type a domain like yourcompany.com, without www or https.";
  if (SUFFIXES.has(d)) return "Enter your own domain, for example yourcompany.com.ph.";
  if (shared.some((s) => d === s || d.endsWith(`.${s}`))) return "This is a MailTide shared domain and cannot be connected.";
  if (sentire.some((s) => d === s || d.endsWith(`.${s}`))) return "Sentire's own domains cannot be connected.";
  return null;
}

export const verifyValue = (token: string) => `mailtide-verify=${token}`;

/**
 * Which DNS records are safe to add early, and which move the domain's email (MTD-142).
 * MX, SPF and autodiscover belong to the switch: adding them early would send mail, or the
 * domain's own phones and Outlook, to MailTide before it is ready.
 */
export function splitRecords<T extends { type: string }>(checks: T[]): { early: T[]; atSwitch: T[] } {
  const sw = (c: T) => c.type === "MX" || c.type === "TXT (SPF)" || c.type === "CNAME";
  return { early: checks.filter((c) => !sw(c)), atSwitch: checks.filter(sw) };
}

/** Why a domain cannot start receiving yet, or null. The mail server refuses mail to addresses it does not have. */
export function receiveProblem(domain: string, mailboxes: number): string | null {
  return mailboxes > 0 ? null : `Create at least one mailbox on ${domain} first. Email to an address that does not exist is returned to the sender.`;
}
