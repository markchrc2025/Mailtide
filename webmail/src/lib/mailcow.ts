// mailcow admin API, used by the admin console. The key lives only in the app's
// environment (MAILCOW_API_KEY) and is limited on mailcow to the app server's IP.
export const MAILCOW_URL = (process.env.MAILCOW_API_URL || "https://mx.sentire.solutions").replace(/\/$/, "");

export function hasMailcow() {
  return !!process.env.MAILCOW_API_KEY;
}

export class MailcowError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function call<T>(path: string, body?: unknown): Promise<T> {
  if (!process.env.MAILCOW_API_KEY) throw new MailcowError(503, "The admin console is not connected to mailcow yet.");
  const res = await fetch(`${MAILCOW_URL}/api/v1/${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { "X-API-Key": process.env.MAILCOW_API_KEY, "Content-Type": "application/json", Accept: "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  const text = await res.text();
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new MailcowError(502, `mailcow answered ${res.status}.`);
  }
  if (res.status === 401 || (data as { type?: string; msg?: string })?.msg === "authentication failed") {
    throw new MailcowError(503, "mailcow refused the API key. Check MAILCOW_API_KEY and the allowed IP.");
  }
  if (Array.isArray(data) && data.some((x: { type?: string }) => x?.type === "danger" || x?.type === "error")) {
    const m = data.find((x: { type?: string }) => x?.type === "danger" || x?.type === "error") as { msg?: unknown };
    throw new MailcowError(422, `mailcow: ${Array.isArray(m.msg) ? m.msg.join(" ") : String(m.msg)}`);
  }
  return data as T;
}

export type McDomain = { domain_name: string; active: number | string; mboxes_in_domain: number; quota_used_in_domain: string | number; max_quota_for_domain: number; description?: string };
export type McMailbox = {
  username: string;
  name: string;
  domain: string;
  active: number | string;
  quota: number;
  quota_used: number;
  messages: number;
  last_imap_login?: number | string;
  attributes?: Record<string, string>;
};
export type McAlias = { id: number; address: string; goto: string; active: number | string; domain: string };

const list = <T>(x: unknown): T[] => (Array.isArray(x) ? (x as T[]) : x && typeof x === "object" && Object.keys(x).length ? [x as T] : []);

export const mailcow = {
  domains: async () => list<McDomain>(await call("get/domain/all")),
  mailboxes: async (domain: string) => list<McMailbox>(await call(`get/mailbox/all/${encodeURIComponent(domain)}`)),
  aliases: async () => list<McAlias>(await call("get/alias/all")),
  dkim: async (domain: string) => (await call<{ dkim_txt?: string; dkim_selector?: string }>(`get/dkim/${encodeURIComponent(domain)}`)) || {},
  /** mustChange: the password is temporary, so MailTide asks the person for their own at first sign-in. */
  addMailbox: (m: { local_part: string; domain: string; name: string; password: string; quotaMb: number; mustChange?: boolean }) =>
    call("add/mailbox", { local_part: m.local_part, domain: m.domain, name: m.name, password: m.password, password2: m.password, quota: String(m.quotaMb), active: "1", force_pw_update: m.mustChange ? "1" : "0" }),
  mailbox: async (username: string) => (await call<McMailbox | Record<string, never>>(`get/mailbox/${encodeURIComponent(username)}`)) as McMailbox | null,
  /** The person's own password: clears the "must change" mark. */
  setOwnPassword: (username: string, password: string) => call("edit/mailbox", { items: [username], attr: { password, password2: password, force_pw_update: "0" } }),
  editMailbox: (username: string, attr: Record<string, unknown>) => call("edit/mailbox", { items: [username], attr }),
  deleteMailbox: (username: string) => call("delete/mailbox", [username]),
  /** Per-mailbox sending limit, for example 20 a day (frame s, m, h or d). */
  rateLimit: (username: string, value: number, frame: "s" | "m" | "h" | "d") =>
    call("edit/rl-mbox", { items: [username], attr: { rl_value: String(value), rl_frame: frame } }),
  addAlias: (address: string, goto: string) => call("add/alias", { address, goto, active: "1" }),
  deleteAlias: (id: number) => call("delete/alias", [String(id)]),
  /** active false: the mail server does not take mail for it yet (until its DNS points here). */
  addDomain: (domain: string, description: string, active = true) =>
    call("add/domain", { domain, description, aliases: "400", mailboxes: "50", defquota: "5120", maxquota: "10240", quota: "51200", active: active ? "1" : "0", backupmx: "0", relay_all_recipients: "0", restart_sogo: "10" }),
  editDomain: (domain: string, attr: Record<string, unknown>) => call("edit/domain", { items: [domain], attr }),
  addDkim: (domain: string) => call("add/dkim", { domains: domain, dkim_selector: "dkim", key_size: 2048 }),
  // Sieve filters of a mailbox (MailTide keeps one, named "MailTide").
  filters: async (username: string) => list<{ id: number; script_desc: string; filter_type: string; active: number | string }>(await call(`get/filters/${encodeURIComponent(username)}`)),
  addFilter: (username: string, script: string) => call("add/filter", { username, script_desc: "MailTide", filter_type: "postfilter", active: "1", script_data: script }),
  editFilter: (id: number, script: string) => call("edit/filter", { items: [String(id)], attr: { script_desc: "MailTide", filter_type: "postfilter", active: "1", script_data: script } }),
  deleteFilter: (id: number) => call("delete/filter", [String(id)]),
  // Spam filter settings of a mailbox: the score where mail goes to Junk, and allow and block lists.
  spamScore: async (username: string) => (await call<{ score?: string } | Record<string, never>>(`get/spam-score/${encodeURIComponent(username)}`)) as { score?: string },
  setSpamScore: (username: string, score: string) => call("edit/spam-score", { items: [username], attr: { spam_score: score } }),
  policies: async (username: string, kind: "wl" | "bl") => list<{ prefid: number; value: string }>(await call(`get/policy_${kind}_mailbox/${encodeURIComponent(username)}`)),
  addPolicy: (username: string, kind: "wl" | "bl", from: string) => call("add/mailbox-policy", { username, object_list: kind, object_from: from }),
  deletePolicy: (prefid: number) => call("delete/mailbox-policy", [String(prefid)]),
};
