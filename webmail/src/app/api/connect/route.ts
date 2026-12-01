import { z } from "zod";
import { authed, fail, json } from "@/lib/http";
import { hasDb, q } from "@/lib/db";
import { hasMailcow, mailcow } from "@/lib/mailcow";
import { audit, forgetOrgs, orgById, orgOf } from "@/lib/org";
import { verifyValue } from "@/lib/domainrules";
import { getSession, enterAccount } from "@/lib/session";
import { createOrganization, currentClaim, dnsStatus, domainProblem, grantFor, normDomain, startClaim, verifyClaim } from "@/lib/connect";

export const dynamic = "force-dynamic";

/**
 * Connect your domain, for personal accounts (plan O3). The wizard asks for its state here and
 * moves on with one action per step: start, verify, organization, dns, mailbox.
 */
export const GET = authed(async (user) => {
  if (!hasDb() || !hasMailcow()) return fail("Connecting a domain is not available right now.", 503);
  if (await orgOf(user.email)) return json({ personal: false });
  const [grant, claim] = await Promise.all([grantFor(user.email), currentClaim(user.email)]);
  const org = claim?.org_id ? await orgById(claim.org_id) : null;
  const step = !claim ? 1 : !claim.verified_at ? 3 : !claim.org_id ? 4 : 5;
  return json({
    personal: true,
    grant,
    // Paid checkout opens with Sentire Cloud billing (P3A); until then only a Platform Owner grant can continue.
    checkout: false,
    claim: claim && { domain: claim.domain, record: { type: "TXT", name: "@", value: verifyValue(claim.token) }, verified: !!claim.verified_at, expires: claim.expires_at, org: org && { id: org.id, name: org.name } },
    step,
  });
});

const Start = z.object({ action: z.literal("start"), domain: z.string().min(3).max(253) });
const Org = z.object({ action: z.literal("organization"), name: z.string().trim().min(2).max(100) });
const Box = z.object({ action: z.literal("mailbox"), local: z.string().trim().toLowerCase(), password: z.string().min(12).max(128) });
const Simple = z.object({ action: z.enum(["verify", "dns", "cancel"]) });
const Body = z.union([Start, Org, Box, Simple]);

export const POST = authed(async (user, req: Request) => {
  if (!hasDb() || !hasMailcow()) return fail("Connecting a domain is not available right now.", 503);
  if (await orgOf(user.email)) return fail("Your mailbox already belongs to an organization. Add domains in the Admin Console.", 403);
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return fail("Check what you typed.");
  const b = p.data;
  const me = user.email.toLowerCase();

  if (b.action === "start") {
    const grant = await grantFor(me);
    if (!grant) return fail("Choose a Mail plan first. Payment opens soon; right now only plans given by Sentire can continue.", 402);
    const domain = normDomain(b.domain);
    const problem = await domainProblem(domain);
    if (problem) return fail(problem, 409);
    const c = await startClaim(domain, me, null);
    await audit("platform", me, "Domains", `Started connecting ${domain}`);
    return json({ ok: true, domain, record: { type: "TXT", name: "@", value: verifyValue(c.token) } });
  }

  const c = await currentClaim(me);
  if (!c) return fail("Start by typing your domain.", 409);

  if (b.action === "cancel") {
    if (c.org_id) return fail("The organization exists already; remove the domain from the Admin Console instead.", 409);
    await q("delete from domain_claims where domain = $1 and claimant = $2", [c.domain, me]);
    return json({ ok: true });
  }
  if (b.action === "verify") {
    const r = await verifyClaim(c);
    if (r === "taken") return fail("Someone else proved this domain first. If it is yours, contact Sentire support.", 409);
    return json({ status: r, checkedAt: new Date().toISOString() });
  }
  if (!c.verified_at) return fail("Add the TXT record and check it first.", 409);

  if (b.action === "organization") {
    if (c.org_id) return json({ ok: true, org: c.org_id });
    const grant = await grantFor(me);
    if (!grant) return fail("Your plan is no longer available. Contact Sentire support.", 402);
    const id = await createOrganization(c, b.name, grant);
    return json({ ok: true, org: id });
  }
  if (!c.org_id) return fail("Name your organization first.", 409);
  const org = await orgById(c.org_id);
  if (!org) return fail("That organization was not found.", 404);

  if (b.action === "dns") {
    const s = await dnsStatus(c.domain, org.id, me);
    return json({ checks: s.checks, live: s.live, checkedAt: new Date().toISOString() });
  }

  if (b.action !== "mailbox") return fail("Unknown step.");
  // mailbox: the registrant's first address on the new domain becomes the organization's Org Owner.
  const live = (await q<{ state: string }>("select state from org_domains where domain = $1", [c.domain]))[0]?.state === "live";
  if (!live) return fail("Your domain is not live yet. Add the MX and SPF records first.", 409);
  // On their own domain people may use any normal name (reserved names apply only to shared domains).
  if (!/^[a-z0-9]([a-z0-9._-]{0,62}[a-z0-9])?$/.test(b.local) || b.local.includes("..")) return fail("Use letters, numbers, dots, hyphens or underscores.");
  const address = `${b.local}@${c.domain}`;
  const name = (await q<{ name: string }>("select name from personal_accounts where email = $1", [me]))[0]?.name || b.local;
  await mailcow.addMailbox({ local_part: b.local, domain: c.domain, name, password: b.password, quotaMb: 5120 });
  await q("insert into roles (org, member, role) values ($1, $2, 'Org Owner') on conflict (org, member) do update set role = 'Org Owner'", [org.id, address]);
  await q("update domain_claims set completed_at = now() where domain = $1 and claimant = $2", [c.domain, me]);
  await audit(org.id, me, "Users and roles", `Created mailbox ${address}; it is the Org Owner as the person who verified the domain`);
  forgetOrgs();
  // Switch this browser to the new mailbox, so the Admin Console opens on the new organization.
  const session = await getSession();
  if (!enterAccount(session, address, b.password)) {
    // The browser already holds five accounts: the new mailbox replaces the one in use.
    const cur = session.email;
    session.accounts = (session.accounts ?? []).filter((a) => a.email !== cur);
    enterAccount(session, address, b.password);
  }
  await session.save();
  return json({ ok: true, address, next: "/admin" });
});
