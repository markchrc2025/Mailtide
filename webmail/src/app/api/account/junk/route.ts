import { z } from "zod";
import { authed, fail, json } from "@/lib/http";
import { hasMailcow, mailcow } from "@/lib/mailcow";

export const dynamic = "force-dynamic";
const NOT_READY = "Junk email settings are not available right now. Please try again later.";
// mailcow's spam score pairs: above the first, mail goes to Junk; above the second, it is refused.
const LEVELS = { standard: "8,15", strict: "5,15" } as const;

async function state(email: string) {
  const [score, wl, bl] = await Promise.all([mailcow.spamScore(email), mailcow.policies(email, "wl"), mailcow.policies(email, "bl")]);
  const s = (score.score || "").replace(/\s+/g, "");
  return {
    level: s === LEVELS.strict ? "strict" : "standard",
    safe: wl.map((x) => ({ id: x.prefid, value: x.value })),
    blocked: bl.map((x) => ({ id: x.prefid, value: x.value })),
  };
}

export const GET = authed(async (user) => {
  if (!hasMailcow()) return fail(NOT_READY, 503);
  return json(await state(user.email.toLowerCase()));
});

const Body = z.union([
  z.object({ level: z.enum(["standard", "strict"]) }),
  z.object({ add: z.enum(["safe", "blocked"]), value: z.string().trim().toLowerCase().max(254).regex(/^(\*@)?[a-z0-9._%+-]*@?[a-z0-9.-]+\.[a-z]{2,}$/, "Enter an email address or a domain, like name@example.com or example.com.") }),
  z.object({ remove: z.number().int().positive() }),
]);

export const POST = authed(async (user, req: Request) => {
  if (!hasMailcow()) return fail(NOT_READY, 503);
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return fail(p.error.issues[0]?.message || "Check the junk email settings.");
  const email = user.email.toLowerCase();
  const b = p.data;
  try {
    if ("level" in b) await mailcow.setSpamScore(email, b.level === "strict" ? LEVELS.strict : "default");
    else if ("add" in b) await mailcow.addPolicy(email, b.add === "safe" ? "wl" : "bl", b.value.includes("@") ? b.value : `*@${b.value}`);
    else {
      const now = await state(email);
      // Only the person's own list entries can be removed.
      if (![...now.safe, ...now.blocked].some((x) => x.id === b.remove)) return fail("That entry is not on your lists.", 404);
      await mailcow.deletePolicy(b.remove);
    }
  } catch (e) {
    console.error("[mailtide] junk", (e as Error).message);
    return fail("The mail server did not answer. Please try again.", 502);
  }
  return json(await state(email));
});
