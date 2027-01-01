import { z } from "zod";
import { authed, fail, json } from "@/lib/http";
import { hasDb, q } from "@/lib/db";
import { hasMailcow, mailcow } from "@/lib/mailcow";
import { audit, orgById, orgOf } from "@/lib/org";
import { verifyValue } from "@/lib/domainrules";
import { createOrganization, currentClaim, dnsStatus, domainMailboxes, domainProblem, grantFor, isReceiving, normDomain, pauseReceiving, startClaim, startReceiving, verifyClaim } from "@/lib/connect";

export const dynamic = "force-dynamic";

/**
 * Connect your domain, for personal accounts (plan O3). The wizard asks for its state here and
 * moves on with one action per step: start, verify, organization, mailbox, then the switch:
 * receive (the mail server starts taking mail), dns (MX and SPF seen) and finish.
 */
export const GET = authed(async (user) => {
  if (!hasDb() || !hasMailcow()) return fail("Connecting a domain is not available right now.", 503);
  if (await orgOf(user.email)) return json({ personal: false });
  const [grant, claim] = await Promise.all([grantFor(user.email), currentClaim(user.email)]);
  const org = claim?.org_id ? await orgById(claim.org_id) : null;
  const mailboxes = org ? await domainMailboxes(claim!.domain) : [];
  const receiving = org ? await isReceiving(claim!.domain) : false;
  const owner = org ? await ownerOf(org.id) : null;
  const step = !claim ? 1 : !claim.verified_at ? 3 : !claim.org_id ? 4 : receiving ? 6 : 5;
  return json({
    personal: true,
    grant,
    // Paid checkout opens with Sentire Cloud billing (P3A); until then only a Platform Owner grant can continue.
    checkout: false,
    claim: claim && { domain: claim.domain, record: { type: "TXT", name: "@", value: verifyValue(claim.token) }, verified: !!claim.verified_at, expires: claim.expires_at, org: org && { id: org.id, name: org.name } },
    mailboxes: mailboxes.map((m) => ({ ...m, owner: m.address === owner })),
    receiving,
    step,
  });
});

/** The organization's first Org Owner: the first mailbox made here. */
async function ownerOf(orgId: string): Promise<string | null> {
  return (await q<{ member: string }>("select member from roles where org = $1 and role = 'Org Owner' order by member limit 1", [orgId]))[0]?.member ?? null;
}

const Start = z.object({ action: z.literal("start"), domain: z.string().min(3).max(253) });
const Org = z.object({ action: z.literal("organization"), name: z.string().trim().min(2).max(100) });
const Box = z.object({ action: z.literal("mailbox"), local: z.string().trim().toLowerCase(), name: z.string().trim().max(120).default(""), password: z.string().min(12).max(128) });
const Simple = z.object({ action: z.enum(["verify", "dns", "cancel", "receive", "pause", "finish"]) });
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
    return json({ checks: s.checks, live: s.live, receiving: s.receiving, checkedAt: new Date().toISOString() });
  }

  const owner = await ownerOf(org.id);
  if (b.action === "receive" || b.action === "pause") {
    if (b.action === "receive" && !owner) return fail("Create your own mailbox first.", 409);
    const problem = await (b.action === "receive" ? startReceiving : pauseReceiving)(c.domain, org.id, me);
    if (problem) return fail(problem, 409);
    return json({ ok: true });
  }
  if (b.action === "finish") {
    const s = await dnsStatus(c.domain, org.id, me);
    if (!s.live) return fail("Your domain is not live yet. Add the MX and SPF records first.", 409);
    await q("update domain_claims set completed_at = now() where domain = $1 and claimant = $2", [c.domain, me]);
    return json({ ok: true, next: `/login?add=1&email=${encodeURIComponent(owner || "")}` });
  }

  if (b.action !== "mailbox") return fail("Unknown step.");
  // Mailboxes come before the DNS change (MTD-142). The first one is the registrant's own and becomes the
  // organization's Org Owner; the next ones are for colleagues, who set their own password at first sign-in.
  // On their own domain people may use any normal name (reserved names apply only to shared domains).
  if (!/^[a-z0-9]([a-z0-9._-]{0,62}[a-z0-9])?$/.test(b.local) || b.local.includes("..")) return fail("Use letters, numbers, dots, hyphens or underscores.");
  const address = `${b.local}@${c.domain}`;
  if ((await domainMailboxes(c.domain)).some((m) => m.address === address)) return fail(`${address} already exists.`, 409);
  const mine = owner ? undefined : (await q<{ name: string }>("select name from personal_accounts where email = $1", [me]))[0]?.name;
  await mailcow.addMailbox({ local_part: b.local, domain: c.domain, name: b.name || mine || b.local, password: b.password, quotaMb: 5120, mustChange: !!owner });
  if (!owner) await q("insert into roles (org, member, role) values ($1, $2, 'Org Owner') on conflict (org, member) do update set role = 'Org Owner'", [org.id, address]);
  await audit(org.id, me, owner ? "Mailboxes" : "Users and roles", owner ? `Mailbox ${address} created` : `Created mailbox ${address}; it is the Org Owner as the person who verified the domain`);
  return json({ ok: true, address });
});
