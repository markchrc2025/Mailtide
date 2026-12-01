import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { staffRole } from "@/lib/org";
import PlatformApp from "@/components/PlatformApp";

export const dynamic = "force-dynamic";

export default async function PlatformPage() {
  const user = await requireUser();
  if (!user) redirect("/login");
  const staff = await staffRole(user.email);
  if (!staff) redirect("/mail");
  return (
    <div className="min-h-screen bg-bg font-body text-ink">
      <PlatformApp owner={staff === "Platform Owner"} />
    </div>
  );
}
