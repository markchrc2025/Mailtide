// Address rules for personal accounts on shared domains (no imports, so tests can load it).

/** Names nobody can register on a shared domain (FR-38, plus app senders and look-alikes). */
export const RESERVED = new Set([
  "admin", "administrator", "postmaster", "abuse", "security", "support", "billing", "no-reply", "noreply",
  "sentire", "mailtide", "root", "hostmaster", "webmaster", "help", "info", "sales", "contact", "alerts",
  "postal", "canary", "mailer-daemon", "system", "staff", "team", "official", "verify", "account", "accounts",
]);

/** Why a local part is refused, or null when it is fine. */
export function localProblem(local: string): string | null {
  const l = local.toLowerCase();
  if (l.length < 3 || l.length > 32) return "Use 3 to 32 characters.";
  if (!/^[a-z0-9.]+$/.test(l)) return "Use only letters, numbers and dots.";
  if (l.startsWith(".") || l.endsWith(".") || l.includes("..")) return "A dot can't be first, last or next to another dot.";
  if (/^\d+$/.test(l)) return "Use at least one letter.";
  const bare = l.replace(/\./g, "");
  if (RESERVED.has(l) || RESERVED.has(bare) || bare.startsWith("sentire") || bare.startsWith("mailtide")) return "That name is reserved. Choose another.";
  return null;
}

