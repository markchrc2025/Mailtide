import { z } from "zod";
import { fail, json } from "@/lib/http";
import { q } from "@/lib/db";
import { adminRoute, audit, roleOf } from "@/lib/org";

export const dynamic = "force-dynamic";

const Body = z.object({ to: z.string().trim().toLowerCase().email() });

/** Org Owner only: hand ownership to another member. The new owner becomes Org Owner; you become Org Admin. */
export const POST = adminRoute(async ({ user, org, role }, req: Request) => {
  if (role !== "Org Owner") return fail("Only an Org Owner can transfer ownership.", 403);
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return fail("Pick the member who becomes Org Owner.");
  const to = p.data.to;
  const me = user.email.toLowerCase();
  if (to === me) return fail("You are already the Org Owner.");
  if (!org.domains.includes(to.split("@")[1])) return fail("The new owner must be a member of your organization.", 403);
  const before = await roleOf(to);
  await q("insert into roles (org, member, role) values ($1, $2, 'Org Owner') on conflict (org, member) do update set role = 'Org Owner'", [org.id, to]);
  await q("insert into roles (org, member, role) values ($1, $2, 'Org Admin') on conflict (org, member) do update set role = 'Org Admin'", [org.id, me]);
  await audit(org.id, me, "Members", `Transferred ownership to ${to} (was ${before}); ${me} is now Org Admin`);
  return json({ ok: true });
});
