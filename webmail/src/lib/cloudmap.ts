// Sentire Cloud to MailTide mapping (plan O5). No imports besides node:crypto, so tests can load it.
// Formats are Sentire Cloud's as of commit e280cf6: sentire.event.v1 envelope, X-Sentire-Signature
// "t=<unix>,v1=<hex HMAC-SHA256 of `${t}.${body}`>", entitlement states ACTIVE, READ_ONLY, OFF.
import { createHmac, timingSafeEqual } from "node:crypto";

export type CloudState = "ACTIVE" | "READ_ONLY" | "OFF";
export type CloudRole = "OWNER" | "ADMIN" | "BILLING" | "MEMBER";

/** Same check as Sentire Cloud's verifySignature; several secrets allow rotation. */
export function verifyCloudSignature(secrets: string[], header: string | null, body: string, now = Date.now() / 1000, tolerance = 300): boolean {
  if (!header) return false;
  const parts = Object.fromEntries(header.split(",").map((p) => p.trim().split("=") as [string, string]));
  const t = Number(parts.t);
  if (!t || !parts.v1 || Math.abs(now - t) > tolerance) return false;
  const given = Buffer.from(parts.v1, "hex");
  return secrets.some((s) => {
    const want = Buffer.from(createHmac("sha256", s).update(`${t}.${body}`).digest("hex"), "hex");
    return want.length === given.length && timingSafeEqual(want, given);
  });
}

/** Cloud's four customer roles to MailTide's (decided 28 Nov: Developer stays a MailTide permission). */
export function roleFromCloud(r: CloudRole): "Org Owner" | "Org Admin" | "Billing Manager" | "Member" {
  return r === "OWNER" ? "Org Owner" : r === "ADMIN" ? "Org Admin" : r === "BILLING" ? "Billing Manager" : "Member";
}

/**
 * What an entitlement state means for mail (Gap 4): ACTIVE (also Cloud's PAST_DUE) works normally;
 * READ_ONLY (SUSPENDED) stops sending but keeps receiving; OFF (CANCELLED, EXPIRED, none) stops sending
 * and leaves sign-in for export only.
 */
export function mailBehaviour(state: CloudState): { sending: boolean; receiving: boolean; banner: string | null } {
  if (state === "ACTIVE") return { sending: true, receiving: true, banner: null };
  if (state === "READ_ONLY") return { sending: false, receiving: true, banner: "Payment is overdue. Sending is paused until it is settled; you still receive mail." };
  return { sending: false, receiving: true, banner: "This organization has no active Mail plan. Sign in to export your mail, or choose a plan." };
}

/** Mail limits from entitlement limits (keys from the MailTide system design). */
export function mailLimits(limits: Record<string, unknown>): { quotaMb: number | null; sendPerHour: number | null; maxMailboxes: number | null } {
  const n = (k: string) => (typeof limits[k] === "number" ? (limits[k] as number) : typeof limits[k] === "string" && limits[k] !== "" ? Number(limits[k]) : null);
  const gb = n("mail.storage_gb_per_mailbox");
  return { quotaMb: gb && gb > 0 ? Math.round(gb * 1024) : null, sendPerHour: n("mail.send_per_hour"), maxMailboxes: n("mail.max_mailboxes") };
}
