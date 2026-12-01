import { hasDb, q } from "@/lib/db";
import { audit } from "@/lib/org";
import { setSending } from "@/lib/personal";

export const dynamic = "force-dynamic";

const APP_URL = (process.env.APP_URL || "https://mailtide.sentire.solutions").replace(/\/$/, "");

/** Public: the link in the confirmation email. Confirms the recovery email and switches sending on. */
export async function GET(req: Request) {
  const t = new URL(req.url).searchParams.get("t") || "";
  if (!hasDb() || t.length < 20) return Response.redirect(`${APP_URL}/login?confirm=invalid`, 303);
  try {
    const r = await q<{ email: string; status: string }>(
      "update personal_accounts set confirmed_at = now(), confirm_token = null where confirm_token = $1 and confirmed_at is null returning email, status",
      [t],
    );
    if (!r.length) return Response.redirect(`${APP_URL}/login?confirm=used`, 303);
    if (r[0].status === "active") await setSending(r[0].email, true);
    await audit("platform", r[0].email, "Accounts", "Confirmed the recovery email; sending on");
    return Response.redirect(`${APP_URL}/login?confirm=ok`, 303);
  } catch (e) {
    console.error("[mailtide] confirm", (e as Error).message);
    return Response.redirect(`${APP_URL}/login?confirm=error`, 303);
  }
}
