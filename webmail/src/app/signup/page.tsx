import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import SignupForm from "@/components/SignupForm";
import { Brand } from "@/components/Logo";
import { signupDomain, signupOpen } from "@/lib/personal";
import { hasDb } from "@/lib/db";
import { hasMailcow } from "@/lib/mailcow";

export const dynamic = "force-dynamic";

export default async function SignupPage() {
  if (await requireUser()) redirect("/mail");
  const open = signupOpen() && hasDb() && hasMailcow();
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-bg px-6 py-12">
      <div className="espresso rounded-2xl p-3">
        <Brand tagline="Sentire's native mail" />
      </div>
      {open ? (
        <SignupForm domain={signupDomain()} />
      ) : (
        <div className="flex w-full max-w-[460px] flex-col gap-3 rounded-[18px] border border-line bg-white p-8 text-center">
          <h2 className="font-head m-0 text-2xl font-semibold tracking-tight">Sign-ups are not open yet</h2>
          <p className="m-0 text-sm text-ink-soft">Free MailTide mailboxes are coming soon.</p>
          <a href="/login" className="text-[13px]">
            Sign in
          </a>
        </div>
      )}
    </div>
  );
}
