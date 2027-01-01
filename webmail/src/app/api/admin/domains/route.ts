import { z } from "zod";
import { fail, json } from "@/lib/http";
import { adminRoute, audit } from "@/lib/org";
import { mailcow } from "@/lib/mailcow";
import { checkDomain } from "@/lib/dnscheck";
import { adminFail } from "@/lib/adminhttp";
import { q } from "@/lib/db";
import { verifyValue } from "@/lib/domainrules";
import { attachDomain, dnsStatus, domainMailboxes, domainProblem, normDomain, pauseReceiving, startClaim, startReceiving, verifyClaim, type Claim } from "@/lib/connect";

export const dynamic = "force-dynamic";

/** The organization's domains with a live DNS check, or one domain's check (?check=domain) for the setup window. */
export const GET = adminRoute(async ({ org, user }, req: Request) => {
  const one = new URL(req.url).searchParams.get("check");
  try {
    if (one) {
      // Only the organization's own domains; checking also switches a domain live once MX and SPF point here.
      if (!org.domains.includes(one.toLowerCase())) return fail("That domain is not in your organization.", 403);
      const s = await dnsStatus(one.toLowerCase(), org.id, user.email);
      return json({ domain: one, checks: s.checks, ok: s.ok, live: s.live, receiving: s.receiving });
    }
    const all = (await mailcow.domains()).filter((d) => org.domains.includes(d.domain_name));
    const domains = await Promise.all(
      all.map(async (d) => {
        const dk = await mailcow.dkim(d.domain_name).catch(() => ({}) as { dkim_selector?: string; dkim_txt?: string });
        return { name: d.domain_name, active: String(d.active) === "1", mailboxes: Number(d.mboxes_in_domain) || 0, ...(await checkDomain(d.domain_name, { selector: dk.dkim_selector, txt: dk.dkim_txt })) };
      }),
    );
    return json({ domains });
  } catch (e) {
    return adminFail(e);
  }
});

const Body = z.object({ domain: z.string().trim().min(3).max(253), action: z.enum(["start", "verify", "receive", "pause"]).default("start") });

/**
 * Adds a domain to the organization (plan O3): first a TXT record proves the organization controls it,
 * then the domain goes on the mail server (not taking mail until its MX points here).
 */
export const POST = adminRoute(async ({ user, org }, req: Request) => {
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return fail("Type a domain like yourcompany.com");
  const domain = normDomain(p.data.domain);
  try {
    if (p.data.action === "receive" || p.data.action === "pause") {
      // Before the MX change: the mail server starts taking the domain's mail (MTD-142).
      if (!org.domains.includes(domain)) return fail("That domain is not in your organization.", 403);
      const problem = await (p.data.action === "receive" ? startReceiving : pauseReceiving)(domain, org.id, user.email);
      if (problem) return fail(problem, 409);
      return json({ ok: true, domain });
    }
    if (p.data.action === "start") {
      const problem = await domainProblem(domain);
      if (problem) return fail(problem, 409);
      const c = await startClaim(domain, user.email, org.id);
      await audit(org.id, user.email, "Domains", `Started connecting ${domain}`);
      return json({ domain, record: { type: "TXT", name: "@", value: verifyValue(c.token) } });
    }
    const c = (await q<Claim>("select * from domain_claims where domain = $1 and claimant = $2 and org_id = $3", [domain, user.email.toLowerCase(), org.id]))[0];
    if (!c) return fail("Start again: type the domain.", 409);
    const r = await verifyClaim(c);
    if (r === "taken") return fail("Someone else proved this domain first. If it is yours, contact Sentire support.", 409);
    if (r === "waiting") return json({ domain, verified: false });
    if (!c.completed_at) {
      await attachDomain(domain, org.id, org.name, user.email);
      await q("update domain_claims set completed_at = now() where domain = $1 and claimant = $2", [domain, user.email.toLowerCase()]);
    }
    const s = await dnsStatus(domain, org.id, user.email);
    return json({ domain, verified: true, checks: s.checks, live: s.live, receiving: s.receiving, mailboxes: (await domainMailboxes(domain)).length });
  } catch (e) {
    return adminFail(e);
  }
});
