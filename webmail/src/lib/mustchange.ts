import { hasMailcow, mailcow } from "./mailcow";

// Whether the mail server marks a mailbox "must change password" (set by a temporary password).
// Cached for a minute per mailbox, so each request does not ask mailcow again.
const TTL = 60_000;
const g = globalThis as unknown as { __mtMustChange?: Map<string, { v: boolean; at: number }> };
const cache: Map<string, { v: boolean; at: number }> = (g.__mtMustChange ??= new Map());

export async function mustChangePassword(email: string): Promise<boolean> {
  if (!hasMailcow()) return false;
  const k = email.toLowerCase();
  const hit = cache.get(k);
  if (hit && Date.now() - hit.at < TTL) return hit.v;
  let v = false;
  try {
    const m = await mailcow.mailbox(k);
    v = String(m?.attributes?.force_pw_update ?? "0") === "1";
  } catch (e) {
    // If mailcow can't be asked, do not lock the person out; the next check asks again.
    console.error("[mailtide] must-change check", (e as Error).message);
    return hit?.v ?? false;
  }
  cache.set(k, { v, at: Date.now() });
  return v;
}

export function forgetMustChange(email: string) {
  cache.delete(email.toLowerCase());
}
