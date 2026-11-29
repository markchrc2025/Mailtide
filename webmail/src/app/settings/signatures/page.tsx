import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import SignatureSettings from "@/components/SignatureSettings";
import { BUILD } from "@/lib/config";

export const dynamic = "force-dynamic";
export const metadata = { title: "Signatures · MailTide" };

export default async function SignaturesPage() {
  const user = await requireUser();
  if (!user) redirect("/login");
  return <SignatureSettings email={user.email} build={BUILD} />;
}
