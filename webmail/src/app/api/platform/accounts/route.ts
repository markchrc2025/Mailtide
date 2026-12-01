import { z } from "zod";
import { fail, json } from "@/lib/http";
import { hasDb, q } from "@/lib/db";
import { mailcow } from "@/lib/mailcow";
import { audit, staffRoute } from "@/lib/org";
import { setSending } from "@/lib/personal";

export const dynamic = "force-dynamic";

/** Sentire staff: personal accounts, newest first. */
export const GET = staffRoute(async () => {
  if (!hasDb()) return json({ accounts: [] });
  const accounts = await q(
    "select email, name, recovery_email, confirmed_at, status, limit_stage, created_ip, created_at from personal_accounts order by created_at desc limit 500",
  );
  return json({ accounts });
});

const Body = z.object({ email: z.string().email(), action: z.enum(["suspend", "restore"]), reason: z.string().trim().min(3).max(300) });

/** Sentire staff: suspend a personal account (abuse) or restore it. Always with a reason, always audited. */
export const POST = staffRoute(async ({ user }, req: Request) => {
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return fail("Pick an account, suspend or restore, and give a reason.");
  const { email, action, reason } = p.data;
  const e = email.toLowerCase();
  const row = (await q<{ confirmed_at: string | null }>("select confirmed_at from personal_accounts where email = $1", [e]))[0];
  if (!row) return fail("That is not a personal account.", 404);
  const off = action === "suspend";
  await mailcow.editMailbox(e, { active: off ? "0" : "1" });
  await setSending(e, !off && !!row.confirmed_at);
  await q("update personal_accounts set status = $2 where email = $1", [e, off ? "suspended" : "active"]);
  await audit("platform", user.email, "Accounts", `${off ? "Suspended" : "Restored"} ${e}`, { reason });
  return json({ ok: true });
});
