import { hasDb, q } from "./db";
import { cleanPrefs, DEFAULT_PREFS, type Prefs } from "./prefdefs";

/** A person's saved settings on the server side (defaults when none are saved). */
export async function prefsOf(email: string): Promise<Prefs> {
  if (!hasDb()) return DEFAULT_PREFS;
  try {
    const r = await q<{ prefs: unknown }>("select prefs from user_prefs where email = $1", [email.toLowerCase()]);
    return cleanPrefs(r[0]?.prefs);
  } catch {
    return DEFAULT_PREFS;
  }
}
