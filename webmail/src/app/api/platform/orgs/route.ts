import { json } from "@/lib/http";
import { hasDb, q } from "@/lib/db";
import { staffRoute } from "@/lib/org";

export const dynamic = "force-dynamic";

/** Sentire staff: every organization with its domains, owners and plan. */
export const GET = staffRoute(async () => {
  if (!hasDb()) return json({ orgs: [] });
  const orgs = await q(
    `select o.id, o.name, o.status, o.plan, o.complimentary_until::text as complimentary_until, o.created_by, o.created_at,
            coalesce((select json_agg(json_build_object('domain', d.domain, 'state', d.state) order by d.domain) from org_domains d where d.org_id = o.id and d.released_at is null), '[]') as domains,
            coalesce((select json_agg(r.member order by r.member) from roles r where r.org = o.id and r.role = 'Org Owner'), '[]') as owners
       from organizations o where o.status <> 'deleted' order by o.created_at`,
  );
  return json({ orgs });
});
