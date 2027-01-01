// Connect your domain (plan O3). A person proves they control a domain with a TXT record; the first
// to prove it wins. A personal account that proves a domain creates an organization and becomes its
// Org Owner (through its first mailbox on that domain). An organization's admin can prove another
// domain for their own organization the same way. Nothing is added to the mail server until the
// domain is proved. The mail server takes mail for it only after the person turns receiving on, which
// needs a mailbox first and comes BEFORE the MX change (MTD-142): a domain that is off refuses every
// email and every sign-in, so changing the MX first would return mail to its senders.
import { randomBytes } from "node:crypto";
import { promises as dns } from "node:dns";
import { hasDb, q } from "./db";
import { mailcow } from "./mailcow";
import { checkDomain } from "./dnscheck";
import { audit, forgetOrgs, isSharedDomain, SENTIRE_DOMAINS, SHARED_DOMAINS } from "./org";
import { domainShapeProblem, receiveProblem, verifyValue } from "./domainrules";

export type Claim = {
  domain: string;
  claimant: string;
  org_id: string | null;
  token: string;
  created_at: string;
  expires_at: string;
  verified_at: string | null;
  completed_at: string | null;
};

export type Grant = { id: number; email: string; plan: string; until: string; reason: string };

export const normDomain = (d: string) => d.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "").replace(/\.$/, "");

/** The open Complimentary grant for this account, if the Platform Owner gave one. */
export async function grantFor(email: string): Promise<Grant | null> {
  if (!hasDb()) return null;
  const r = await q<Grant>(
    "select id, email, plan, until::text as until, reason from complimentary_grants where lower(email) = lower($1) and revoked_at is null and used_org is null and until >= current_date order by created_at desc limit 1",
    [email],
  );
  return r[0] || null;
}

/** The newest claim this person is working on (not finished, not expired). */
export async function currentClaim(claimant: string): Promise<Claim | null> {
  const r = await q<Claim>(
    "select * from domain_claims where claimant = $1 and completed_at is null and (verified_at is not null or expires_at > now()) order by created_at desc limit 1",
    [claimant.toLowerCase()],
  );
  return r[0] || null;
}

/** Why this domain cannot be connected, or null. */
export async function domainProblem(domain: string): Promise<string | null> {
  const shape = domainShapeProblem(domain, SHARED_DOMAINS, SENTIRE_DOMAINS);
  if (shape) return shape;
  const taken = await q("select 1 from org_domains where domain = $1 and released_at is null", [domain]);
  if (taken.length) return "This domain is already connected to an organization on MailTide. If it is yours, contact Sentire support.";
  const won = await q("select 1 from domain_claims where domain = $1 and verified_at is not null and completed_at is null", [domain]);
  if (won.length) return "Someone has already proved this domain and is setting it up. If it is yours, contact Sentire support.";
  const onServer = (await mailcow.domains().catch(() => [])).some((d) => d.domain_name === domain);
  if (onServer) return "This domain is already on MailTide. If it is yours, contact Sentire support.";
  return null;
}

/** Starts (or restarts) a claim and returns the TXT record to add. */
export async function startClaim(domain: string, claimant: string, orgId: string | null): Promise<Claim> {
  const token = randomBytes(12).toString("hex");
  const r = await q<Claim>(
    `insert into domain_claims (domain, claimant, org_id, token) values ($1, $2, $3, $4)
     on conflict (domain, claimant) do update set token = excluded.token, org_id = excluded.org_id, created_at = now(),
       expires_at = now() + interval '7 days', verified_at = null, completed_at = null
     returning *`,
    [domain, claimant.toLowerCase(), orgId, token],
  );
  return r[0];
}

async function txtRecords(domain: string): Promise<string[]> {
  try {
    return (await dns.resolveTxt(domain)).map((r) => r.join(""));
  } catch {
    return [];
  }
}

/**
 * Looks for the claim's TXT record. When found, this claim wins the domain unless someone proved it
 * first (one verified claim per domain, enforced by the database).
 */
export async function verifyClaim(c: Claim): Promise<"verified" | "waiting" | "taken"> {
  if (c.verified_at) return "verified";
  const found = (await txtRecords(c.domain)).some((t) => t.trim() === verifyValue(c.token));
  if (!found) return "waiting";
  if (await domainProblem(c.domain)) return "taken";
  try {
    const r = await q("update domain_claims set verified_at = now() where domain = $1 and claimant = $2 and verified_at is null returning domain", [c.domain, c.claimant]);
    if (!r.length) return "taken";
  } catch {
    return "taken"; // someone else's claim was verified a moment earlier
  }
  await audit(c.org_id || "platform", c.claimant, "Domains", `Proved control of ${c.domain} (TXT record)`);
  return "verified";
}

/** Puts a proved domain on the mail server (not taking mail yet) and records it for the organization. */
export async function attachDomain(domain: string, orgId: string, orgName: string, actor: string) {
  await q(
    `insert into org_domains (domain, org_id, state, verified_at, created_by) values ($1, $2, 'verified', now(), $3)
     on conflict (domain) do update set org_id = excluded.org_id, state = 'verified', verified_at = now(), live_at = null,
       receiving_at = null, released_at = null, created_by = excluded.created_by, created_at = now()
     where org_domains.released_at is not null`,
    [domain, orgId, actor],
  );
  try {
    await mailcow.addDomain(domain, `${orgName} (connected in MailTide)`, false);
  } catch (e) {
    // A domain that already exists on the server (left over) is fine; anything else is a real failure.
    if (!(await mailcow.domains()).some((d) => d.domain_name === domain)) throw e;
  }
  await mailcow.addDkim(domain).catch(() => undefined);
  forgetOrgs();
  await audit(orgId, actor, "Domains", `Domain ${domain} added to the organization; waiting for DNS records`);
}

/** Creates the organization for a proved domain. The registrant becomes Org Owner through their first mailbox (step 6). */
export async function createOrganization(c: Claim, name: string, grant: Grant | null): Promise<string> {
  const id = `o_${randomBytes(6).toString("hex")}`;
  await q(
    "insert into organizations (id, name, plan, complimentary_until, complimentary_reason, created_by) values ($1, $2, $3, $4, $5, $6)",
    [id, name, grant?.plan ?? null, grant?.until ?? null, grant?.reason ?? null, c.claimant],
  );
  if (grant) await q("update complimentary_grants set used_org = $2 where id = $1", [grant.id, id]);
  await q("update domain_claims set org_id = $3 where domain = $1 and claimant = $2", [c.domain, c.claimant, id]);
  await audit(id, c.claimant, "Organization", `Created the organization by connecting ${c.domain}`, grant ? { plan: grant.plan, complimentaryUntil: grant.until } : {});
  await attachDomain(c.domain, id, name, c.claimant);
  return id;
}

/** The mailboxes a domain has on the mail server. */
export async function domainMailboxes(domain: string): Promise<{ address: string; name: string }[]> {
  return (await mailcow.mailboxes(domain)).filter((m) => m.domain === domain || m.username.endsWith(`@${domain}`)).map((m) => ({ address: m.username, name: m.name }));
}

/** Whether the mail server takes mail for the domain now. */
export async function isReceiving(domain: string): Promise<boolean> {
  const d = (await mailcow.domains()).find((x) => x.domain_name === domain);
  return !!d && String(d.active) === "1";
}

/** Turns receiving on before the MX change. Returns why not, or null. */
export async function startReceiving(domain: string, orgId: string, actor: string): Promise<string | null> {
  const problem = receiveProblem(domain, (await domainMailboxes(domain)).length);
  if (problem) return problem;
  if (await isReceiving(domain)) return null;
  await mailcow.editDomain(domain, { active: "1" });
  await q("update org_domains set receiving_at = now() where domain = $1 and org_id = $2", [domain, orgId]);
  await audit(orgId, actor, "Domains", `Turned on receiving for ${domain}; ready for its MX change`);
  return null;
}

/** Turns receiving off again when the switch is put off. Refused once the domain is live or its MX points here. */
export async function pauseReceiving(domain: string, orgId: string, actor: string): Promise<string | null> {
  const row = (await q<{ state: string }>("select state from org_domains where domain = $1 and org_id = $2", [domain, orgId]))[0];
  if (!row) return "That domain is not in your organization.";
  const mx = (await checkDomain(domain)).checks.find((x) => x.type === "MX")?.status === "found";
  if (row.state === "live" || mx) return `${domain} already sends its email to MailTide. Change its MX back to your old provider first.`;
  await mailcow.editDomain(domain, { active: "0" });
  await q("update org_domains set receiving_at = null where domain = $1 and org_id = $2", [domain, orgId]);
  await audit(orgId, actor, "Domains", `Turned off receiving for ${domain}; the switch is put off`);
  return null;
}

/** DNS check; when MX and SPF point here the domain goes live and the mail server starts taking its mail. */
export async function dnsStatus(domain: string, orgId: string, actor: string) {
  const dk = await mailcow.dkim(domain).catch(() => ({}) as { dkim_selector?: string; dkim_txt?: string });
  const res = await checkDomain(domain, { selector: dk.dkim_selector, txt: dk.dkim_txt });
  const mx = res.checks.find((x) => x.type === "MX")?.status === "found";
  const spf = res.checks.find((x) => x.type === "TXT (SPF)")?.status === "found";
  let live = false;
  const row = (await q<{ state: string }>("select state from org_domains where domain = $1 and org_id = $2", [domain, orgId]))[0];
  if (row?.state === "live") live = true;
  else if (row && mx && spf) {
    await mailcow.editDomain(domain, { active: "1" });
    await q("update org_domains set state = 'live', live_at = now() where domain = $1", [domain]);
    forgetOrgs();
    await audit(orgId, actor, "Domains", `${domain} is live (MX and SPF OK)`);
    live = true;
  }
  return { ...res, live, receiving: live || (await isReceiving(domain)) };
}

export { isSharedDomain };
