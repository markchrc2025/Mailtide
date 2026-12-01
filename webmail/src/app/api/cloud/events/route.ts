import { fail, json } from "@/lib/http";
import { hasDb, q } from "@/lib/db";
import { hasMailcow, mailcow } from "@/lib/mailcow";
import { audit, forgetOrgs } from "@/lib/org";
import { mailBehaviour, mailLimits, verifyCloudSignature, type CloudState } from "@/lib/cloudmap";

export const dynamic = "force-dynamic";

const APP_ID = process.env.CLOUD_APP_ID || "mailtide";

type Envelope = {
  specversion?: string;
  id?: string;
  type?: string;
  company?: string | null;
  data?: { organizationId?: string; appId?: string; state?: CloudState; plan?: string | null; limits?: Record<string, unknown>; version?: number };
};

/**
 * Sentire Cloud's event endpoint (plan O5). Off until the Platform Owner sets CLOUD_EVENT_SECRET (one or
 * more, comma separated, for rotation). Handles account.entitlement.changed for MailTide: the linked
 * organization's plan, sending on or off, and mailbox storage follow the entitlement. Every event is
 * applied once (by its id) and only when its version is newer.
 */
export async function POST(req: Request) {
  const secrets = (process.env.CLOUD_EVENT_SECRET || "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!secrets.length || !hasDb()) return fail("Sentire Cloud events are not switched on.", 503);
  const body = await req.text();
  if (!verifyCloudSignature(secrets, req.headers.get("x-sentire-signature"), body)) return fail("Bad signature.", 401);
  let e: Envelope;
  try {
    e = JSON.parse(body);
  } catch {
    return fail("Not JSON.", 400);
  }
  const id = e.id || req.headers.get("x-sentire-event-id") || "";
  const type = e.type || req.headers.get("x-sentire-event") || "";
  if (!id || !type) return fail("Missing event id or type.", 400);
  const fresh = await q("insert into cloud_events (id, type, organization) values ($1, $2, $3) on conflict (id) do nothing returning id", [id, type, e.company ?? null]);
  if (!fresh.length) return json({ ok: true, duplicate: true });

  if (type !== "account.entitlement.changed" || e.data?.appId !== APP_ID) return json({ ok: true, ignored: true });
  const d = e.data;
  const org = (await q<{ id: string; status: string; cloud_version: number | null }>("select id, status, cloud_version from organizations where cloud_id = $1", [d.organizationId]))[0];
  if (!org) return json({ ok: true, ignored: "no linked organization" });
  if (org.cloud_version != null && (d.version ?? 0) <= org.cloud_version) return json({ ok: true, ignored: "older version" });

  const state: CloudState = d.state || "OFF";
  const how = mailBehaviour(state);
  const lim = mailLimits(d.limits || {});
  await q(
    "update organizations set plan = $2, cloud_state = $3, cloud_version = $4, complimentary_until = null, complimentary_reason = null where id = $1",
    [org.id, d.plan ?? null, state, d.version ?? 0],
  );
  forgetOrgs();
  if (hasMailcow() && org.status !== "closing") {
    const doms = await q<{ domain: string }>("select domain from org_domains where org_id = $1 and released_at is null", [org.id]);
    const boxes = (await Promise.all(doms.map((x) => mailcow.mailboxes(x.domain).catch(() => [])))).flat();
    for (const b of boxes) {
      const attr: Record<string, unknown> = { smtp_access: how.sending ? "1" : "0" };
      if (lim.quotaMb) attr.quota = String(lim.quotaMb);
      await mailcow.editMailbox(b.username, attr).catch(() => undefined);
      if (lim.sendPerHour) await mailcow.rateLimit(b.username, lim.sendPerHour, "h").catch(() => undefined);
    }
  }
  await audit(org.id, "Sentire Cloud", "Plan", `Plan from Sentire Cloud: ${d.plan || "none"} (${state}); sending ${how.sending ? "on" : "off"}`, { version: d.version, limits: d.limits });
  return json({ ok: true });
}
