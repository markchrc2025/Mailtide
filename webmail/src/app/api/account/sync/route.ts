import { authed, fail, json } from "@/lib/http";
import { hasMailcow, mailcow } from "@/lib/mailcow";

export const dynamic = "force-dynamic";

/** Whether phones and other mail apps may use POP for this mailbox (IMAP and SMTP are always on). */
export const GET = authed(async (user) => {
  if (!hasMailcow()) return json({ pop: false });
  const m = await mailcow.mailbox(user.email.toLowerCase()).catch(() => null);
  return json({ pop: String(m?.attributes?.pop3_access ?? "0") === "1" });
});

export const POST = authed(async (user, req: Request) => {
  if (!hasMailcow()) return fail("This setting is not available right now.", 503);
  const b = (await req.json().catch(() => null)) as { pop?: unknown } | null;
  if (typeof b?.pop !== "boolean") return fail("Choose on or off.");
  try {
    await mailcow.editMailbox(user.email.toLowerCase(), { pop3_access: b.pop ? "1" : "0" });
  } catch (e) {
    console.error("[mailtide] pop", (e as Error).message);
    return fail("The mail server did not answer. Please try again.", 502);
  }
  return json({ pop: b.pop });
});
