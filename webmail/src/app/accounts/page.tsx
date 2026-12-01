import { redirect } from "next/navigation";
import { getSession, knownAccounts } from "@/lib/session";
import AccountPicker from "@/components/AccountPicker";

export const dynamic = "force-dynamic";

/** Pick an account (MTD-116): every account this browser knows, signed in or out. */
export default async function AccountsPage() {
  const list = knownAccounts(await getSession());
  if (!list.length) redirect("/login?add=1");
  return <AccountPicker initial={list} />;
}
