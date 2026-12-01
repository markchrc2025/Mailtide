// Organizations, members and roles (plan O1, 1 Dec 2026).
//
// An organization is a record of its own (table organizations) with an id, a name and the domains it
// has proved it controls (table org_domains). Everything that belongs to an organization (roles,
// invitations, shared mailboxes, audit lines) is keyed by the organization's id, never by its name.
// A person on a shared domain (mail.sentire.solutions) is a personal account: they belong to no
// organization, see no directory and have no Admin. Sentire staff (Platform Owner, Platform Admin)
// live in platform_staff. Until Sentire Cloud holds all of this (O5), MailTide's database does.
import { hasDb, q } from "./db";
import { authed, fail } from "./http";

export type Role = "Org Owner" | "Org Admin" | "Billing Manager" | "Developer" | "Member";
export const ROLES: Role[] = ["Org Owner", "Org Admin", "Billing Manager", "Developer", "Member"];
export type StaffRole = "Platform Owner" | "Platform Admin";

export type Org = {
  id: string;
  name: string;
  /** Domains the organization owns and uses (verified or live). */
  domains: string[];
  status: string;
  plan: string | null;
  complimentaryUntil: string | null;
};

/** Shared domains for personal accounts. They are never part of an organization. */
export const SHARED_DOMAINS = (process.env.SHARED_DOMAINS || "mail.sentire.solutions")
  .split(",")
  .map((s) => s.trim().toLowerCase())
  .filter(Boolean);

/** Sentire's own domains: no customer can ever connect these. */
export const SENTIRE_DOMAINS = ["sentire.solutions"];

/** Used only when there is no database (local development). */
const FALLBACK: Org[] = [
  { id: "sentire", name: "Sentire Solutions", domains: ["sentire.solutions", "mailtide.sentire.solutions"], status: "active", plan: "Internal", complimentaryUntil: null },
  { id: "mcrc", name: "MCRC Tax and Accounting Services", domains: ["mcrctas.com", "mail.mcrctas.com"], status: "active", plan: null, complimentaryUntil: null },
];
const FALLBACK_OWNERS: Record<string, string> = { "crcanlubo@sentire.solutions": "sentire", "christian.canlubo@mcrctas.com": "mcrc" };

const domainOf = (email: string) => (email.split("@")[1] || "").toLowerCase();
export const isSharedDomain = (d: string) => SHARED_DOMAINS.includes(d.toLowerCase());

// A small cache: the domain to organization map changes only when a domain is connected or removed.
const g = globalThis as unknown as { __mtOrgs?: { at: number; byDomain: Map<string, Org>; byId: Map<string, Org> } };
const TTL = 60_000;

async function load() {
  const byDomain = new Map<string, Org>();
  const byId = new Map<string, Org>();
  if (!hasDb()) {
    for (const o of FALLBACK) {
      byId.set(o.id, o);
      for (const d of o.domains) byDomain.set(d, o);
    }
    return { at: Date.now(), byDomain, byId };
  }
  const rows = await q<{ id: string; name: string; status: string; plan: string | null; complimentary_until: string | null; domain: string | null }>(
    `select o.id, o.name, o.status, o.plan, o.complimentary_until::text as complimentary_until, d.domain
       from organizations o
       left join org_domains d on d.org_id = o.id and d.state in ('verified', 'live')
      where o.status <> 'deleted'`,
  );
  for (const r of rows) {
    let o = byId.get(r.id);
    if (!o) {
      o = { id: r.id, name: r.name, domains: [], status: r.status, plan: r.plan, complimentaryUntil: r.complimentary_until };
      byId.set(r.id, o);
    }
    if (r.domain && !isSharedDomain(r.domain)) {
      o.domains.push(r.domain);
      byDomain.set(r.domain, o);
    }
  }
  return { at: Date.now(), byDomain, byId };
}

async function cache() {
  if (!g.__mtOrgs || Date.now() - g.__mtOrgs.at > TTL) g.__mtOrgs = await load();
  return g.__mtOrgs;
}

/** Call after creating or changing an organization or its domains. */
export function forgetOrgs() {
  g.__mtOrgs = undefined;
}

/** The organization a mailbox belongs to, by its domain. Null for personal accounts (shared domains, or no organization). */
export async function orgOf(email: string): Promise<Org | null> {
  const d = domainOf(email);
  if (!d || isSharedDomain(d)) return null;
  return (await cache()).byDomain.get(d) || null;
}

export async function orgById(id: string): Promise<Org | null> {
  return (await cache()).byId.get(id) || null;
}

/** The person's role in their organization, or null for a personal account. */
export async function roleOf(email: string): Promise<Role | null> {
  const e = email.toLowerCase();
  const org = await orgOf(e);
  if (!org) return null;
  if (!hasDb()) return FALLBACK_OWNERS[e] === org.id ? "Org Owner" : "Member";
  try {
    const r = await q<{ role: Role }>("select role from roles where org = $1 and member = $2", [org.id, e]);
    return r[0]?.role || "Member";
  } catch {
    return "Member";
  }
}

/** How many Org Owners an organization has (an organization always keeps at least one). */
export async function ownerCount(orgId: string): Promise<number> {
  if (!hasDb()) return 1;
  const r = await q<{ n: string }>("select count(*) n from roles where org = $1 and role = 'Org Owner'", [orgId]);
  return Number(r[0]?.n || 0);
}

/** Sentire staff role, or null. */
export async function staffRole(email: string): Promise<StaffRole | null> {
  const e = email.toLowerCase();
  if (!hasDb()) return e === "crcanlubo@sentire.solutions" ? "Platform Owner" : null;
  try {
    const r = await q<{ role: StaffRole }>("select role from platform_staff where email = $1", [e]);
    return r[0]?.role || null;
  } catch {
    return null;
  }
}

export const isAdminRole = (r: Role | null) => r === "Org Owner" || r === "Org Admin";

type User = { email: string; password: string; name?: string };
export type AdminCtx = { user: User; org: Org; role: Role };

/** Admin API routes: signed in, in an organization, and Org Owner or Org Admin of it (checked on the server). */
export function adminRoute<A extends unknown[]>(fn: (ctx: AdminCtx, ...args: A) => Promise<Response>) {
  return authed<A>(async (user, ...args) => {
    const org = await orgOf(user.email);
    if (!org) return fail("Personal accounts have no organization to manage. Connect a domain to create one.", 403);
    const role = await roleOf(user.email);
    if (!role || !isAdminRole(role)) return fail("Only organization admins can do that.", 403);
    return fn({ user, org, role }, ...args);
  });
}

/** Platform routes: Sentire staff only. `owner` limits a route to the Platform Owner. */
export function staffRoute<A extends unknown[]>(fn: (ctx: { user: User; staff: StaffRole }, ...args: A) => Promise<Response>, owner = false) {
  return authed<A>(async (user, ...args) => {
    const staff = await staffRole(user.email);
    if (!staff || (owner && staff !== "Platform Owner")) return fail("Only Sentire staff can do that.", 403);
    return fn({ user, staff }, ...args);
  });
}

/** Audit lines are keyed by organization id ("platform" for Sentire staff actions). */
export async function audit(orgId: string, actor: string, area: string, action: string, detail: Record<string, unknown> = {}) {
  if (!hasDb()) return;
  try {
    await q("insert into audit (org, actor, area, action, detail) values ($1, $2, $3, $4, $5)", [orgId, actor, area, action, JSON.stringify(detail)]);
  } catch (e) {
    console.error("[mailtide] audit", (e as Error).message);
  }
}
