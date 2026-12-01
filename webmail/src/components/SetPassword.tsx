"use client";
import { useState } from "react";
import { api } from "@/lib/client";
import { Brand } from "@/components/Logo";
import { PasswordFields, usePasswordFields } from "@/components/PasswordFields";

/** Screen 1: chosen after signing in with a temporary password; the mailbox stays closed until saved. */
export default function SetPassword({ email, org }: { email: string; org: string }) {
  const f = usePasswordFields(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!f.ready) return setError("Check the password rules below.");
    setBusy(true);
    setError("");
    try {
      const r = await api<{ signedIn: boolean }>("/api/account/password", { method: "POST", body: JSON.stringify({ next: f.next, again: f.again }) });
      window.location.href = r.signedIn ? "/mail" : "/login";
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }
  async function signOut() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
    window.location.href = "/login";
  }
  const initials = email.split("@")[0].split(/[._-]+/).filter(Boolean).slice(0, 2).map((x) => x[0]?.toUpperCase()).join("");
  return (
    <div className="flex min-h-[100dvh] flex-col bg-bg">
      <header className="espresso flex h-[52px] items-center px-4">
        <Brand />
      </header>
      <main className="flex flex-1 items-center justify-center p-4">
        <form onSubmit={save} className="flex w-full max-w-[440px] flex-col gap-4 rounded-2xl border border-line bg-white p-7 shadow-sm">
          <div>
            <h1 className="m-0 font-head text-xl font-semibold">Set your own password</h1>
            <p className="m-0 mt-1 text-sm text-muted">You signed in with a temporary password. Choose your own before you open your mailbox.</p>
          </div>
          <div className="flex items-center gap-2.5 rounded-[10px] border border-line bg-paper px-3 py-2.5">
            <span className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-orange text-[13px] font-bold text-white">{initials}</span>
            <span className="min-w-0">
              <b className="block truncate text-sm">{email}</b>
              <span className="text-[13px] text-muted">{org}</span>
            </span>
          </div>
          {error && <div role="alert" className="rounded-[9px] border border-[#f2cfcb] bg-[#fbeceb] px-3 py-2 text-[13px] text-[#b23b2e]">{error}</div>}
          <PasswordFields f={f} />
          <button type="submit" disabled={busy} className="h-11 rounded-[10px] bg-orange text-sm font-semibold text-white hover:bg-orange-press disabled:opacity-60">
            {busy ? "Saving..." : "Save and open my mailbox"}
          </button>
          <p className="m-0 text-[13px] text-muted">
            Your mail, calendar and contacts stay closed until you save. Phones and Outlook will ask for the new password the next time they connect.{" "}
            <button type="button" onClick={signOut} className="text-orange underline">
              Sign out
            </button>
          </p>
        </form>
      </main>
    </div>
  );
}
