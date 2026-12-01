import { z } from "zod";
import { fail, json } from "@/lib/http";
import { adminRoute } from "@/lib/org";
import { CLOSE_DAYS, closeOrganization, reopenOrganization } from "@/lib/orglife";
import { adminFail } from "@/lib/adminhttp";

export const dynamic = "force-dynamic";

const Body = z.object({ confirm: z.string() });

/** Org Owner only: close the organization (type its name to confirm). Sending stops; 30 days to export; then the domains are released. */
export const POST = adminRoute(async ({ user, org, role }, req: Request) => {
  if (role !== "Org Owner") return fail("Only an Org Owner can close the organization.", 403);
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success || p.data.confirm.trim() !== org.name) return fail(`Type the organization's name, ${org.name}, to confirm.`);
  if (org.status === "closing") return fail("The organization is already closing.", 409);
  try {
    await closeOrganization(org.id, user.email);
    return json({ ok: true, days: CLOSE_DAYS });
  } catch (e) {
    return adminFail(e);
  }
});

/** Org Owner only: reopen within the 30 days. */
export const DELETE = adminRoute(async ({ user, org, role }) => {
  if (role !== "Org Owner") return fail("Only an Org Owner can reopen the organization.", 403);
  if (org.status !== "closing") return fail("The organization is not closing.", 409);
  try {
    await reopenOrganization(org.id, user.email);
    return json({ ok: true });
  } catch (e) {
    return adminFail(e);
  }
});
