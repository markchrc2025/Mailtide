// Builds the one Sieve script MailTide keeps for a mailbox (automatic replies, forwarding, rules).
// The mail server runs it on every incoming email, so it works when MailTide is closed.
// Free of imports so the test runner can load it.

export type AutoReply = { on: boolean; useDates: boolean; from: string; to: string; subject: string; message: string; outside: boolean };
export type Forward = { on: boolean; to: string; keepCopy: boolean };
export type RuleCond = { field: "from" | "to" | "subject"; contains: string };
export type RuleAction = { kind: "move" | "read" | "flag" | "forward" | "delete"; value?: string };
export type Rule = { name: string; on: boolean; match: "all" | "any"; conds: RuleCond[]; actions: RuleAction[]; stop: boolean };
export type MailFilters = { autoReply: AutoReply; forward: Forward; rules: Rule[] };

export const EMPTY_FILTERS: MailFilters = {
  autoReply: { on: false, useDates: false, from: "", to: "", subject: "Automatic reply", message: "", outside: false },
  forward: { on: false, to: "", keepCopy: true },
  rules: [],
};

const EMAIL = /^[^\s@"\\]+@[^\s@"\\]+\.[^\s@"\\]+$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const q = (s: string) => `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
// Sieve multi-line text: lines starting with a dot are doubled.
const text = (s: string) => `text:\n${s.replace(/\r/g, "").split("\n").map((l) => (l.startsWith(".") ? `.${l}` : l)).join("\n")}\n.\n`;

/** What is wrong with the settings, or null. */
export function filtersProblem(f: MailFilters): string | null {
  const a = f.autoReply;
  if (a.on && !a.message.trim()) return "Write the automatic reply message.";
  if (a.on && a.message.length > 4000) return "The automatic reply is too long (4,000 characters at most).";
  if (a.on && a.useDates && (!DAY.test(a.from) || !DAY.test(a.to))) return "Choose the start and end dates.";
  if (a.on && a.useDates && a.from > a.to) return "Choose a start date on or before the end date.";
  if (f.forward.on && !EMAIL.test(f.forward.to.trim())) return "Enter the address to forward your email to.";
  if (f.rules.length > 50) return "You can have up to 50 rules.";
  for (const r of f.rules) {
    if (!r.name.trim()) return "Give each rule a name.";
    if (!r.conds.length || r.conds.some((c) => !c.contains.trim())) return `Rule "${r.name}": fill in what to look for.`;
    if (!r.actions.length) return `Rule "${r.name}": choose what to do.`;
    for (const x of r.actions) {
      if (x.kind === "move" && !x.value?.trim()) return `Rule "${r.name}": choose a folder.`;
      if (x.kind === "forward" && !EMAIL.test((x.value || "").trim())) return `Rule "${r.name}": enter a valid address to forward to.`;
    }
  }
  return null;
}

/** The Sieve script, or null when nothing is switched on. ownDomains limits automatic replies to the organization unless "outside" is on. */
export function buildSieve(f: MailFilters, opts: { trash: string; ownDomains: string[] }): string | null {
  const parts: string[] = [];
  const a = f.autoReply;
  if (a.on) {
    const conds: string[] = [];
    if (a.useDates) conds.push(`currentdate :zone "+0800" :value "ge" "date" ${q(a.from)}`, `currentdate :zone "+0800" :value "le" "date" ${q(a.to)}`);
    if (!a.outside && opts.ownDomains.length) conds.push(`address :domain :is "from" [${opts.ownDomains.map(q).join(", ")}]`);
    const reply = `vacation :days 1 :subject ${q(a.subject.trim() || "Automatic reply")} ${text(a.message)};`;
    parts.push(conds.length ? `if allof (${conds.join(", ")}) {\n  ${reply}\n}` : reply);
  }
  for (const r of f.rules.filter((x) => x.on)) {
    const tests = r.conds.map((c) => (c.field === "subject" ? `header :contains "subject" ${q(c.contains.trim())}` : `address :contains ${q(c.field)} ${q(c.contains.trim())}`));
    // Flags first: Sieve applies a flag only to the email filed after it (MTD-127). Then forwarding, then filing.
    const rank = { read: 0, flag: 0, forward: 1, move: 2, delete: 2 } as const;
    const acts = [...r.actions].sort((x, y) => rank[x.kind] - rank[y.kind]).map((x) => {
      if (x.kind === "move") return `fileinto ${q(x.value!.trim())};`;
      if (x.kind === "read") return `addflag "\\\\Seen";`;
      if (x.kind === "flag") return `addflag "\\\\Flagged";`;
      if (x.kind === "forward") return `redirect :copy ${q(x.value!.trim())};`;
      return `fileinto ${q(opts.trash)};`;
    });
    if (r.stop) acts.push("stop;");
    parts.push(`# Rule: ${r.name.replace(/[\r\n]/g, " ")}\nif ${r.match === "any" ? "anyof" : "allof"} (${tests.join(", ")}) {\n  ${acts.join("\n  ")}\n}`);
  }
  if (f.forward.on) parts.push(f.forward.keepCopy ? `redirect :copy ${q(f.forward.to.trim())};` : `redirect ${q(f.forward.to.trim())};`);
  if (!parts.length) return null;
  return `# Written by MailTide. Change it in MailTide Settings, not here.\nrequire ["fileinto", "vacation", "copy", "imap4flags", "date", "relational"];\n\n${parts.join("\n\n")}\n`;
}

/** Keeps only well-formed filter settings. */
export function cleanFilters(raw: unknown): MailFilters {
  const o = (raw && typeof raw === "object" ? raw : {}) as Partial<MailFilters>;
  const s = (v: unknown, max = 200) => (typeof v === "string" ? v.slice(0, max) : "");
  const b = (v: unknown) => v === true;
  const ar = (o.autoReply || {}) as Partial<AutoReply>;
  const fw = (o.forward || {}) as Partial<Forward>;
  const rules = Array.isArray(o.rules) ? o.rules.slice(0, 50) : [];
  return {
    autoReply: { on: b(ar.on), useDates: b(ar.useDates), from: s(ar.from, 10), to: s(ar.to, 10), subject: s(ar.subject, 200) || "Automatic reply", message: s(ar.message, 4000), outside: b(ar.outside) },
    forward: { on: b(fw.on), to: s(fw.to, 254), keepCopy: fw.keepCopy !== false },
    rules: rules.map((r) => ({
      name: s(r?.name, 80),
      on: r?.on !== false,
      match: r?.match === "any" ? "any" : "all",
      conds: (Array.isArray(r?.conds) ? r.conds : []).slice(0, 10).map((c) => ({ field: (["from", "to", "subject"].includes(c?.field) ? c.field : "from") as RuleCond["field"], contains: s(c?.contains, 200) })),
      actions: (Array.isArray(r?.actions) ? r.actions : []).slice(0, 6).map((x) => ({ kind: (["move", "read", "flag", "forward", "delete"].includes(x?.kind) ? x.kind : "read") as RuleAction["kind"], value: s(x?.value, 254) })),
      stop: b(r?.stop),
    })),
  };
}
