import { boxFor } from "@/lib/shared";
import { authed, fail, json } from "@/lib/http";
import { withFolder } from "@/lib/imap";
import { parseOne } from "@/lib/message";

export const dynamic = "force-dynamic";

export const GET = authed(async (user, req: Request, ctx: { params: Promise<{ uid: string }> }) => {
  const box = await boxFor(user, req, "read");
  const { uid } = await ctx.params;
  const n = Number(uid);
  if (!Number.isInteger(n) || n <= 0) return fail("Bad message id.");
  const folder = new URL(req.url).searchParams.get("folder") || "INBOX";
  // ?raw=1 hands back the email as a file (.eml), for "Save as".
  if (new URL(req.url).searchParams.get("raw") === "1") {
    const src = await withFolder(box, folder, async (c) => {
      const m = await c.fetchOne(String(n), { uid: true, source: true }, { uid: true });
      return m && m.source ? m.source : null;
    });
    if (!src) return fail("That message is gone. It may have been moved or deleted.", 404);
    return new Response(new Uint8Array(src), {
      headers: { "Content-Type": "message/rfc822", "Content-Disposition": `attachment; filename="email-${n}.eml"`, "Cache-Control": "no-store" },
    });
  }
  const out = await withFolder(box, folder, (c) => parseOne(c, folder, n, true));
  if (!out) return fail("That message is gone. It may have been moved or deleted.", 404);
  return json(out);
});
