// Pure helpers for the composer: signatures in a plain-text body, and recipient suggestions.
// No server or browser APIs here, so the same code runs in tests.

/** team: kept for a shared mailbox and offered to everyone who sends from it. */
export type Signature = { id: number; mailbox: string; name: string; body: string; team?: boolean };
export type SignatureDefaults = Record<string, { forNew: number | null; forReply: number | null }>;
export type SignatureData = { ready: boolean; signatures: Signature[]; defaults: SignatureDefaults };

export type Importance = "normal" | "high" | "low";

export type Suggestion = { name: string; address: string; source: "contact" | "org" | "shared" | "recent" };

const QUOTE_MARKS = [/\n\nOn .+ wrote:\n/, /\n\n---------- Forwarded message ----------\n/];

/** Where the quoted original starts in a reply or forward, or -1 for a new email. */
export function quoteStart(text: string): number {
  let at = -1;
  for (const re of QUOTE_MARKS) {
    const m = re.exec(text);
    if (m && (at === -1 || m.index < at)) at = m.index;
  }
  return at;
}

export const SIG_ATTR = "data-mt-sig";
export const QUOTE_ATTR = "data-mt-quote";
const QUOTE_STYLE = "margin:0 0 0 2px;padding-left:10px;border-left:2px solid #D8CFC3;color:#5E554C";

export function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** Plain lines as the editor keeps them: one block per line, an empty block for an empty line. */
export function linesToHtml(text: string): string {
  return text
    .split("\n")
    .map((l) => (l.trim() === "" ? "<div><br></div>" : `<div>${escapeHtml(l)}</div>`))
    .join("");
}

/** A signature as its own marked block, so it can be swapped or removed later without touching the message. */
export function signatureHtml(body: string): string {
  return `<div ${SIG_ATTR}="1">${linesToHtml(body.trim())}</div>`;
}

/**
 * The body an email opens with: what was written, then the signature, then any quoted original.
 * The text comes from a new email, a reply ("On ... wrote:" with "> " lines) or a forward.
 */
export function initialBodyHtml(text: string, signature: string): string {
  const q = quoteStart(text);
  const mine = (q === -1 ? text : text.slice(0, q)).replace(/\s+$/, "");
  const quote = q === -1 ? "" : text.slice(q).replace(/^\n+/, "");
  let out = mine ? linesToHtml(mine) : "<div><br></div>";
  if (signature.trim()) out += `<div><br></div>${signatureHtml(signature)}`;
  if (quote) {
    const [head, ...rest] = quote.split("\n");
    const inner = / wrote:$/.test(head)
      ? `<div>${escapeHtml(head)}</div><blockquote style="${QUOTE_STYLE}">${linesToHtml(rest.map((l) => l.replace(/^> ?/, "")).join("\n"))}</blockquote>`
      : linesToHtml(quote);
    out += `<div><br></div><div ${QUOTE_ATTR}="1">${inner}</div>`;
  }
  return out;
}

/** The signature a new composer starts with, for this sender and this kind of email. */
export function defaultSignature(data: SignatureData | null, mailbox: string, kind: "new" | "reply"): Signature | null {
  if (!data) return null;
  const d = data.defaults[mailbox.toLowerCase()];
  const id = d ? (kind === "new" ? d.forNew : d.forReply) : null;
  return (id && data.signatures.find((s) => s.id === id && s.mailbox === mailbox.toLowerCase())) || null;
}

export function isEmail(s: string): boolean {
  return /^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[^\s@<>(),;:"]{2,}$/.test(s.trim()) && s.trim().length <= 254;
}

/** "Name <a@b.c>" or "a@b.c" to the bare address. */
export function bareAddress(s: string): string {
  return (s.match(/<([^>]+)>/)?.[1] ?? s).trim();
}

const SOURCE_RANK = { contact: 0, org: 1, shared: 1, recent: 2 } as const;

/** One entry per address, keeping the best source and a name when any source has one. */
export function mergeSuggestions(lists: Suggestion[][]): Suggestion[] {
  const by = new Map<string, Suggestion>();
  for (const s of lists.flat()) {
    const address = s.address.trim().toLowerCase();
    if (!isEmail(address)) continue;
    const have = by.get(address);
    if (!have) by.set(address, { ...s, address, name: s.name.trim() });
    else {
      if (!have.name && s.name.trim()) have.name = s.name.trim();
      // A shared mailbox is also a mailbox of the organization; say the more useful thing.
      if (have.source === "org" && s.source === "shared") have.source = "shared";
    }
  }
  return [...by.values()].sort((a, b) => SOURCE_RANK[a.source] - SOURCE_RANK[b.source] || (a.name || a.address).localeCompare(b.name || b.address));
}

/** Matches for what the person has typed so far. Addresses already added are left out. */
export function suggest(pool: Suggestion[], typed: string, taken: string[], limit = 5): Suggestion[] {
  const q = typed.trim().toLowerCase();
  if (!q) return [];
  const used = new Set(taken.map((t) => t.toLowerCase()));
  const scored: { s: Suggestion; score: number }[] = [];
  for (const s of pool) {
    if (used.has(s.address)) continue;
    const name = s.name.toLowerCase();
    const words = name.split(/\s+/);
    let score = -1;
    if (s.address.startsWith(q)) score = 0;
    else if (words.some((w) => w.startsWith(q)) || name.startsWith(q)) score = 1;
    else if (s.address.includes(q) || name.includes(q)) score = 2;
    // A small typing slip is forgiven only when enough was typed to mean one person.
    else if (q.split("@")[0].length >= 4 && near(s.address.split("@")[0], q.split("@")[0])) score = 3;
    if (score >= 0) scored.push({ s, score: score * 10 + SOURCE_RANK[s.source] });
  }
  return scored.sort((a, b) => a.score - b.score).slice(0, limit).map((x) => x.s);
}

/** True when b is a's start with one letter missing, extra or wrong (a small typing slip). */
function near(a: string, b: string): boolean {
  const head = a.slice(0, b.length + 1);
  if (Math.abs(head.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let slips = 0;
  while (i < head.length && j < b.length) {
    if (head[i] === b[j]) {
      i++;
      j++;
    } else {
      if (++slips > 1) return false;
      if (head.length > b.length) i++;
      else if (head.length < b.length) j++;
      else {
        i++;
        j++;
      }
    }
  }
  return true;
}

/** Splits pasted or typed text into the addresses that are finished and the part still being typed. */
export function splitTyped(text: string): { done: string[]; rest: string } {
  if (!/[,;\n]/.test(text)) return { done: [], rest: text };
  const parts = text.split(/[,;\n]/);
  const rest = parts.pop() ?? "";
  return { done: parts.map(bareAddress).filter(Boolean), rest: rest.replace(/^\s+/, "") };
}

/** A saved draft comes back inside the wrapper every sent email gets; take it off so wrappers do not pile up. */
export function unwrapSent(html: string): string {
  const m = /^\s*<div style="font-family:\s*Arial[^"]*">([\s\S]*)<\/div>\s*$/.exec(html);
  return m ? m[1] : html;
}

/**
 * Fonts that are safe to use in email: each is installed on most computers, and each carries
 * fallbacks so a reader without it still sees a similar typeface.
 */
export const EMAIL_FONTS: { name: string; stack: string }[] = [
  ["Arial", "Arial, Helvetica, sans-serif"],
  ["Arial Black", "'Arial Black', Arial, sans-serif"],
  ["Calibri", "Calibri, Candara, Arial, sans-serif"],
  ["Cambria", "Cambria, Georgia, serif"],
  ["Candara", "Candara, Calibri, Arial, sans-serif"],
  ["Century Gothic", "'Century Gothic', Futura, Arial, sans-serif"],
  ["Comic Sans MS", "'Comic Sans MS', 'Comic Sans', cursive"],
  ["Consolas", "Consolas, 'Courier New', monospace"],
  ["Constantia", "Constantia, Georgia, serif"],
  ["Corbel", "Corbel, Calibri, Arial, sans-serif"],
  ["Courier New", "'Courier New', Courier, monospace"],
  ["Franklin Gothic Medium", "'Franklin Gothic Medium', Arial, sans-serif"],
  ["Garamond", "Garamond, Georgia, serif"],
  ["Georgia", "Georgia, 'Times New Roman', serif"],
  ["Helvetica", "Helvetica, Arial, sans-serif"],
  ["Impact", "Impact, 'Arial Black', sans-serif"],
  ["Lucida Console", "'Lucida Console', Monaco, monospace"],
  ["Lucida Sans Unicode", "'Lucida Sans Unicode', 'Lucida Grande', Arial, sans-serif"],
  ["Palatino Linotype", "'Palatino Linotype', Palatino, Georgia, serif"],
  ["Segoe UI", "'Segoe UI', Tahoma, Arial, sans-serif"],
  ["Tahoma", "Tahoma, Verdana, sans-serif"],
  ["Times New Roman", "'Times New Roman', Times, serif"],
  ["Trebuchet MS", "'Trebuchet MS', Tahoma, sans-serif"],
  ["Verdana", "Verdana, Geneva, sans-serif"],
].map(([name, stack]) => ({ name, stack }));

export const DEFAULT_FONT = "Arial";

/** The font name to show for what the browser reports at the cursor (a family list, often quoted). */
export function fontNameOf(reported: string): string {
  const first = reported.split(",")[0].trim().replace(/^['"]|['"]$/g, "");
  if (!first) return DEFAULT_FONT;
  return EMAIL_FONTS.find((f) => f.name.toLowerCase() === first.toLowerCase())?.name ?? first;
}

/** Point sizes as people know them, with the seven steps the browser's size command takes. */
export const FONT_SIZES: { label: string; step: string }[] = [
  ["8", "1"], ["10", "2"], ["12", "3"], ["14", "4"], ["18", "5"], ["24", "6"], ["36", "7"],
].map(([label, step]) => ({ label, step }));
/** The size of text that has no size set (the body is sent at 12 pt, as in Outlook). */
export const DEFAULT_SIZE = "12";

export function sizeLabelOf(reportedStep: string): string {
  return FONT_SIZES.find((s) => s.step === String(reportedStep))?.label ?? DEFAULT_SIZE;
}

/**
 * Which suggestion Tab or Enter takes: the first one, unless what was typed is already a complete
 * address that no suggestion equals. Then nothing is highlighted and the typed address is kept,
 * so a full address is never swapped for a look-alike.
 */
export function defaultHighlight(typed: string, matches: Suggestion[]): number {
  const t = typed.trim().toLowerCase();
  if (!matches.length) return -1;
  if (isEmail(t) && !matches.some((m) => m.address === t)) return -1;
  return 0;
}

/** Reads an email's importance from its Importance and X-Priority headers. */
export function importanceOf(importance: string, xPriority: string): Importance {
  const i = importance.trim().toLowerCase();
  if (i === "high" || i === "low") return i;
  const n = parseInt(xPriority, 10);
  if (n === 1 || n === 2) return "high";
  if (n === 4 || n === 5) return "low";
  return "normal";
}

/** How a line formatted with Quote is sent: a styled block, so a reader does not fold it away as quoted history. */
export const SAID_STYLE = "margin:0 0 0 .6em;padding-left:.8em;border-left:3px solid #ECE6DD;color:#6B6259";
