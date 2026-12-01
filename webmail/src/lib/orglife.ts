// Organization life (plan O4): closing an organization with a 30-day export window, and releasing it.
import { hasDb, q } from "./db";
import { mailcow } from "./mailcow";
import { audit, forgetOrgs } from "./org";

export const CLOSE_DAYS = 30;

/** All mailboxes on the organization's domains. */
async function orgMailboxes(orgId: string): Promise<string[]> {
  const doms = await q<{ domain: string }>("select domain from org_domains where org_id = $1 and released_at is null", [orgId]);
  const boxes = (await Promise.all(doms.map((d) => mailcow.mailboxes(d.domain).catch(() => [])))).flat();
  return boxes.map((b) => b.username);
}

/** Sending stops for every mailbox; people can still sign in and export their mail for 30 days. */
export async function closeOrganization(orgId: string, actor: string) {
  await q(`update organizations set status = 'closing', closing_at = now(), release_after = now() + ($2 || ' days')::interval where id = $1`, [orgId, String(CLOSE_DAYS)]);
  for (const m of await orgMailboxes(orgId)) await mailcow.editMailbox(m, { smtp_access: "0" }).catch(() => undefined);
  forgetOrgs();
  await audit(orgId, actor, "Organization", `Organization closing: sending stopped; mail can be exported for ${CLOSE_DAYS} days, then the domains are released`);
}

/** The Org Owner changed their mind within the 30 days. */
export async function reopenOrganization(orgId: string, actor: string) {
  await q("update organizations set status = 'active', closing_at = null, release_after = null where id = $1 and status = 'closing'", [orgId]);
  for (const m of await orgMailboxes(orgId)) await mailcow.editMailbox(m, { smtp_access: "1" }).catch(() => undefined);
  forgetOrgs();
  await audit(orgId, actor, "Organization", "Organization reopened; sending on again");
}

/**
 * Releases organizations whose 30 days have passed: their domains stop taking mail on MailTide and can
 * be connected again. Mailbox data is not deleted here; deleting data stays a Platform Owner decision.
 */
export async function releaseDue(): Promise<number> {
  if (!hasDb()) return 0;
  const due = await q<{ id: string }>("select id from organizations where status = 'closing' and release_after < now()");
  for (const o of due) {
    const doms = await q<{ domain: string }>("update org_domains set state = 'released', released_at = now() where org_id = $1 and released_at is null returning domain", [o.id]);
    for (const d of doms) await mailcow.editDomain(d.domain, { active: "0" }).catch(() => undefined);
    // A claim still open on a released domain (proved, never finished) must not block it from being connected again.
    if (doms.length) await q("update domain_claims set completed_at = now() where domain = any($1) and completed_at is null", [doms.map((d) => d.domain)]);
    await q("update organizations set status = 'deleted' where id = $1", [o.id]);
    await audit(o.id, "MailTide", "Organization", `Organization closed; released ${doms.map((d) => d.domain).join(", ") || "no domains"}`);
    await audit("platform", "MailTide", "Organization", `Released organization ${o.id}; its mailbox data is kept until the Platform Owner deletes it`);
  }
  if (due.length) forgetOrgs();
  return due.length;
}
