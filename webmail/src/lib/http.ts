import { NextResponse } from "next/server";
import { getSession, requireUser, signOutCurrent } from "./session";

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export function fail(message: string, status = 400) {
  return json({ error: message }, status);
}

type User = { email: string; password: string; name?: string };

/** Wraps a route handler: requires a signed-in user and turns errors into JSON. */
export function authed<A extends unknown[]>(fn: (user: User, ...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    const user = await requireUser();
    if (!user) return fail("Please sign in again.", 401);
    try {
      return await fn(user, ...args);
    } catch (e) {
      const err = e as { authenticationFailed?: boolean; mailbox?: string; message?: string; responseText?: string; status?: number };
      if (err.status === 403) return fail(err.message || "Not allowed.", 403);
      if (err.authenticationFailed) {
        // A shared mailbox that refuses its stored password is not the person's fault: they stay signed in.
        if (err.mailbox && err.mailbox !== user.email.toLowerCase()) return fail("That shared mailbox could not be opened. Ask an admin to check it.", 502);
        // Their own password is refused: end the session, so this browser stops trying it.
        try {
          const s = await getSession();
          signOutCurrent(s);
          await s.save();
        } catch {
          /* the cookie cannot be changed here; the 401 still sends them to sign in */
        }
        return fail("Your password was changed. Please sign in again.", 401);
      }
      console.error("[mailtide]", err.message, err.responseText ?? "");
      return fail("The mail server did not answer. Please try again.", 502);
    }
  };
}
