import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import ConnectWizard from "@/components/ConnectWizard";

export const dynamic = "force-dynamic";

export default async function ConnectPage() {
  if (!(await requireUser())) redirect("/login");
  return (
    <div className="min-h-screen bg-bg font-body text-ink">
      <ConnectWizard />
    </div>
  );
}
