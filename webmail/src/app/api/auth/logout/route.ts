import { getSession, signOutCurrent } from "@/lib/session";
import { json } from "@/lib/http";
import { prefsOf } from "@/lib/prefserver";
import { withFolder, withImap } from "@/lib/imap";
import { folderFor } from "@/lib/folders";

/** Signs out the account in use. It stays in Pick an account (signed out); the next signed-in account takes over. */
export async function POST() {
  const s = await getSession();
  // Settings, Mail, Message handling: "Empty my Trash folder when signing out".
  if (s.email && s.password) {
    const creds = { email: s.email, password: s.password };
    try {
      if ((await prefsOf(s.email)).emptyTrashOnSignOut) {
        const trash = await withImap(creds, (c) => folderFor(c, "trash"));
        await withFolder(creds, trash, async (c) => {
          if ((c.mailbox && typeof c.mailbox === "object" ? c.mailbox.exists : 0) > 0) await c.messageDelete("1:*");
        });
      }
    } catch (e) {
      // Signing out must not fail because Trash could not be emptied.
      console.error("[mailtide] empty trash at sign-out", (e as Error).message);
    }
  }
  const next = signOutCurrent(s);
  await s.save();
  return json({ ok: true, next });
}
