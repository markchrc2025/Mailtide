import { z } from "zod";
import { fail, json } from "@/lib/http";
import { hasDb, q } from "@/lib/db";
import { audit, forgetOrgs, staffRoute } from "@/lib/org";

export const dynamic = "force-dynamic";

/** Sentire staff: Complimentary plans and who they were given to. */
export const GET = staffRoute(async () => {
  if (!hasDb()) return json({ grants: [] });
  const grants = await q(
    `select g.id, g.email, g.plan, g.until::text as until, g.reason, g.granted_by, g.created_at, g.revoked_at, g.used_org, o.name as org_name
       from complimentary_grants g left join organizations o on o.id = g.used_org order by g.created_at desc limit 500`,
  );
  return json({ grants });
});

const Grant = z.object({
  email: z.string().trim().toLowerCase().email().optional(),
  org: z.string().trim().optional(),
  plan: z.enum(["Mail Starter", "Mail Business"]),
  until: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  reason: z.string().trim().min(3).max(300),
});

/**
 * Platform Owner only: give a Complimentary plan to an account (it can then connect a domain) or to an
 * existing organization. Customers can never choose or request this.
 */
export const POST = staffRoute(async ({ user }, req: Request) => {
  const p = Grant.safeParse(await req.json().catch(() => null));
  if (!p.success || (!p.data.email && !p.data.org)) return fail("Give an account or an organization, a plan, an end date and a reason.");
  const { email, org, plan, until, reason } = p.data;
  if (new Date(until) <= new Date()) return fail("The end date must be in the future.");
  if (org) {
    const r = await q("update organizations set plan = $2, complimentary_until = $3, complimentary_reason = $4 where id = $1 returning id", [org, plan, until, reason]);
    if (!r.length) return fail("That organization was not found.", 404);
    await q("insert into complimentary_grants (email, plan, until, reason, granted_by, used_org) values ($1, $2, $3, $4, $5, $6)", [`org:${org}`, plan, until, reason, user.email, org]);
    forgetOrgs();
    await audit(org, user.email, "Plan", `Complimentary ${plan} granted by Sentire until ${until}`, { reason });
  } else {
    try {
      await q("insert into complimentary_grants (email, plan, until, reason, granted_by) values ($1, $2, $3, $4, $5)", [email, plan, until, reason, user.email]);
    } catch {
      return fail("This account already has an open grant. Revoke it first.", 409);
    }
  }
  await audit("platform", user.email, "Plan", `Complimentary ${plan} granted to ${email || org} until ${until}`, { reason });
  return json({ ok: true });
}, true);

/** Platform Owner only: revoke a grant that has not been used yet. */
export const DELETE = staffRoute(async ({ user }, req: Request) => {
  const id = Number(new URL(req.url).searchParams.get("id"));
  if (!id) return fail("Pick a grant.");
  const r = await q<{ email: string }>("update complimentary_grants set revoked_at = now() where id = $1 and revoked_at is null and used_org is null returning email", [id]);
  if (!r.length) return fail("That grant is already used or revoked. Change an organization's plan from its row instead.", 409);
  await audit("platform", user.email, "Plan", `Revoked the Complimentary grant for ${r[0].email}`);
  return json({ ok: true });
}, true);
