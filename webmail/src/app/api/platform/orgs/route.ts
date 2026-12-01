import { z } from "zod";
import { fail, json } from "@/lib/http";
import { hasDb, q } from "@/lib/db";
import { audit, forgetOrgs, staffRoute } from "@/lib/org";
import { releaseDue } from "@/lib/orglife";

export const dynamic = "force-dynamic";

/** Sentire staff: every organization with its domains, owners and plan. */
export const GET = staffRoute(async () => {
  if (!hasDb()) return json({ orgs: [] });
  await releaseDue().catch((e) => console.error("[mailtide] release", (e as Error).message));
  const orgs = await q(
    `select o.id, o.name, o.status, o.release_after::text as release_after, o.cloud_id, o.cloud_state, o.plan, o.complimentary_until::text as complimentary_until, o.created_by, o.created_at,
            coalesce((select json_agg(json_build_object('domain', d.domain, 'state', d.state) order by d.domain) from org_domains d where d.org_id = o.id and d.released_at is null), '[]') as domains,
            coalesce((select json_agg(r.member order by r.member) from roles r where r.org = o.id and r.role = 'Org Owner'), '[]') as owners
       from organizations o where o.status <> 'deleted' order by o.created_at`,
  );
  return json({ orgs });
});

const Link = z.object({ id: z.string().min(2), cloudId: z.string().trim().max(100) });

/** Platform Owner only: link a MailTide organization to its Sentire Cloud organization (empty unlinks). */
export const POST = staffRoute(async ({ user }, req: Request) => {
  const p = Link.safeParse(await req.json().catch(() => null));
  if (!p.success) return fail("Give the organization and its Sentire Cloud id.");
  const cloud = p.data.cloudId || null;
  try {
    const r = await q("update organizations set cloud_id = $2, cloud_version = null where id = $1 returning id", [p.data.id, cloud]);
    if (!r.length) return fail("That organization was not found.", 404);
  } catch {
    return fail("That Sentire Cloud organization is already linked to another MailTide organization.", 409);
  }
  forgetOrgs();
  await audit(p.data.id, user.email, "Organization", cloud ? `Linked to Sentire Cloud organization ${cloud}` : "Unlinked from Sentire Cloud");
  await audit("platform", user.email, "Organization", `${p.data.id} ${cloud ? `linked to Cloud ${cloud}` : "unlinked from Cloud"}`);
  return json({ ok: true });
}, true);
