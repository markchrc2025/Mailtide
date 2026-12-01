import { randomBytes } from "node:crypto";
import { promises as dns } from "node:dns";
import { z } from "zod";
import { fail, json } from "@/lib/http";
import { q } from "@/lib/db";
import { audit, forgetOrgs, orgById, staffRoute } from "@/lib/org";
import { verifyValue } from "@/lib/domainrules";
import { normDomain } from "@/lib/connect";

export const dynamic = "force-dynamic";

const Body = z.object({ domain: z.string().min(3), org: z.string().min(2), action: z.enum(["start", "check"]) });

/**
 * Sentire staff: a domain dispute. The organization that proves control now (a fresh TXT record,
 * sent to them by Sentire) gets the domain; its mailboxes move with it. Both organizations' audit logs record it.
 */
export const POST = staffRoute(async ({ user }, req: Request) => {
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return fail("Give the domain and the organization that claims it.");
  const domain = normDomain(p.data.domain);
  const to = await orgById(p.data.org);
  if (!to) return fail("That organization was not found.", 404);
  const cur = (await q<{ org_id: string }>("select org_id from org_domains where domain = $1 and released_at is null", [domain]))[0];
  if (!cur) return fail("That domain is not on MailTide. The organization can connect it normally.", 404);
  if (cur.org_id === to.id) return fail("That organization already has this domain.", 409);
  const claimant = `dispute:${to.id}`;
  if (p.data.action === "start") {
    const token = randomBytes(12).toString("hex");
    await q(
      `insert into domain_claims (domain, claimant, org_id, token) values ($1, $2, $3, $4)
       on conflict (domain, claimant) do update set token = excluded.token, created_at = now(), expires_at = now() + interval '7 days', verified_at = null, completed_at = null`,
      [domain, claimant, to.id, token],
    );
    await audit("platform", user.email, "Domains", `Dispute opened: ${to.name} claims ${domain} (held by ${cur.org_id})`);
    return json({ record: { type: "TXT", name: "@", value: verifyValue(token) } });
  }
  const c = (await q<{ token: string; expires_at: string }>("select token, expires_at from domain_claims where domain = $1 and claimant = $2", [domain, claimant]))[0];
  if (!c) return fail("Open the dispute first.", 409);
  let txt: string[] = [];
  try {
    txt = (await dns.resolveTxt(domain)).map((r) => r.join(""));
  } catch {
    /* none */
  }
  if (!txt.some((t) => t.trim() === verifyValue(c.token))) return json({ moved: false });
  const from = cur.org_id;
  await q("update org_domains set org_id = $2, verified_at = now() where domain = $1", [domain, to.id]);
  await q("update domain_claims set verified_at = now(), completed_at = now() where domain = $1 and claimant = $2", [domain, claimant]);
  // People on that domain keep their mailboxes; their roles in the old organization end.
  await q("delete from roles where org = $1 and split_part(member, '@', 2) = $2", [from, domain]);
  forgetOrgs();
  await audit(from, "Sentire", "Domains", `${domain} moved to another organization after a domain dispute`);
  await audit(to.id, "Sentire", "Domains", `${domain} added to the organization after a domain dispute (control proved)`);
  await audit("platform", user.email, "Domains", `Dispute decided: ${domain} moved from ${from} to ${to.id}`);
  return json({ moved: true });
});
