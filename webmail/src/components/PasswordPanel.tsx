"use client";
import { useState } from "react";
import { api } from "@/lib/client";
import { PasswordFields, usePasswordFields } from "@/components/PasswordFields";

/** Settings, Account, Password: any signed-in person changes their own password. */
export default function PasswordPanel() {
  const f = usePasswordFields(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!f.ready) return setError("Check the password rules below.");
    setBusy(true);
    setError("");
    setDone(false);
    try {
      const r = await api<{ signedIn: boolean }>("/api/account/password", { method: "POST", body: JSON.stringify({ current: f.current, next: f.next, again: f.again }) });
      if (!r.signedIn) {
        window.location.href = "/login";
        return;
      }
      f.reset();
      setDone(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={save} className="flex max-w-[560px] flex-col gap-3">
      <div>
        <h3 className="m-0 font-head text-base font-semibold">Change your password</h3>
        <p className="m-0 mt-1 text-sm text-ink-soft">This is the password for MailTide, your phone and Outlook. You stay signed in here after you change it.</p>
      </div>
      {error && <div role="alert" className="rounded-[9px] border border-[#f2cfcb] bg-[#fbeceb] px-3 py-2 text-[13px] text-[#b23b2e]">{error}</div>}
      <PasswordFields f={f} />
      <button type="submit" disabled={busy} className="h-10 w-fit rounded-[9px] bg-orange px-4 text-sm font-semibold text-white hover:bg-orange-press disabled:opacity-60">
        {busy ? "Changing..." : "Change password"}
      </button>
      {done && <div role="status" className="w-fit rounded-[9px] border border-[#cfe8d9] bg-[#e9f5ee] px-3 py-2 text-[13px] text-[#2f7d4f]">Password changed. Update it on your phone and in Outlook.</div>}
    </form>
  );
}
