import { authed, fail, json } from "@/lib/http";
import { hasDb, q } from "@/lib/db";
import { cleanPrefs, DEFAULT_PREFS } from "@/lib/prefdefs";

export const dynamic = "force-dynamic";

const validZone = (z: string) => {
  try {
    new Intl.DateTimeFormat("en", { timeZone: z });
    return true;
  } catch {
    return false;
  }
};

/** The signed-in person's settings (defaults when none are saved yet). */
export const GET = authed(async (user) => {
  const email = user.email.toLowerCase();
  if (!hasDb()) return json({ prefs: DEFAULT_PREFS, email, saved: false });
  const r = await q<{ prefs: unknown }>("select prefs from user_prefs where email = $1", [email]);
  // saved tells the browser whether this account has its own settings yet (MTD-134).
  return json({ prefs: cleanPrefs(r[0]?.prefs, validZone), email, saved: r.length > 0 });
});

/** Saves the person's settings; unknown keys and bad values are dropped. */
export const PUT = authed(async (user, req: Request) => {
  if (!hasDb()) return fail("Settings can't be saved right now. Please try again later.", 503);
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return fail("Check the settings.");
  const prefs = cleanPrefs((body as { prefs?: unknown }).prefs, validZone);
  await q(
    "insert into user_prefs (email, prefs, updated_at) values ($1, $2, now()) on conflict (email) do update set prefs = excluded.prefs, updated_at = now()",
    [user.email.toLowerCase(), JSON.stringify(prefs)],
  );
  return json({ prefs });
});
