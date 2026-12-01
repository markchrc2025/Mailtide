import { authed, fail, json } from "@/lib/http";
import { hasDb, q } from "@/lib/db";
import { hasMailcow, mailcow, MailcowError } from "@/lib/mailcow";
import { withImap } from "@/lib/imap";
import { folderFor } from "@/lib/folders";
import { orgOf } from "@/lib/org";
import { buildSieve, cleanFilters, filtersProblem, EMPTY_FILTERS } from "@/lib/sievegen";

export const dynamic = "force-dynamic";
const NOT_READY = "These settings are not available right now. Please try again later.";

/** Automatic replies, forwarding and rules of the signed-in mailbox. */
export const GET = authed(async (user) => {
  if (!hasDb()) return json({ filters: EMPTY_FILTERS });
  const r = await q<{ config: unknown }>("select config from mail_filters where email = $1", [user.email.toLowerCase()]);
  return json({ filters: r[0] ? cleanFilters(r[0].config) : EMPTY_FILTERS });
});

/** Saves them and writes the mailbox's one MailTide filter on the mail server (or removes it when nothing is on). */
export const PUT = authed(async (user, req: Request) => {
  if (!hasDb() || !hasMailcow()) return fail(NOT_READY, 503);
  const body = (await req.json().catch(() => null)) as { filters?: unknown } | null;
  const f = cleanFilters(body?.filters);
  const problem = filtersProblem(f);
  if (problem) return fail(problem);
  const email = user.email.toLowerCase();
  const org = await orgOf(email);
  const trash = await withImap(user, (c) => folderFor(c, "trash")).catch(() => "Trash");
  const script = buildSieve(f, { trash, ownDomains: org?.domains ?? [email.split("@")[1]] });
  try {
    const mine = (await mailcow.filters(email)).filter((x) => x.script_desc === "MailTide");
    if (script) {
      if (mine[0]) await mailcow.editFilter(mine[0].id, script);
      else await mailcow.addFilter(email, script);
      for (const extra of mine.slice(1)) await mailcow.deleteFilter(extra.id);
    } else {
      for (const x of mine) await mailcow.deleteFilter(x.id);
    }
  } catch (e) {
    console.error("[mailtide] filters", (e as Error).message);
    return fail(e instanceof MailcowError && e.status === 422 ? `The mail server refused these settings. ${e.message.replace(/^mailcow:\s*/, "")}` : "The mail server did not answer. Please try again.", 502);
  }
  await q("insert into mail_filters (email, config, updated_at) values ($1, $2, now()) on conflict (email) do update set config = excluded.config, updated_at = now()", [email, JSON.stringify(f)]);
  return json({ filters: f });
});
