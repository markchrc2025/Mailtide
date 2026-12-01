import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { orgOf } from "@/lib/org";
import SetPassword from "@/components/SetPassword";

export const dynamic = "force-dynamic";

/** First sign-in with a temporary password: the person chooses their own before the mailbox opens. */
export default async function PasswordPage() {
  const user = await requireUser({ allowPending: true });
  if (!user) redirect("/login");
  if (!user.pending) redirect("/mail");
  const org = await orgOf(user.email);
  return <SetPassword email={user.email} org={org?.name ?? "Personal"} />;
}
