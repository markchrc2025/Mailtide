"use client";
import { useState } from "react";
import { api } from "@/lib/client";

/** Sign-up for a free personal mailbox (plan O2). Never creates an organization. */
export default function SignupForm({ domain }: { domain: string }) {
  const [name, setName] = useState("");
  const [local, setLocal] = useState("");
  const [password, setPassword] = useState("");
  const [recovery, setRecovery] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<{ email: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await api<{ email: string }>("/api/signup", { method: "POST", body: JSON.stringify({ name, local, password, recovery }) });
      setDone({ email: r.email });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const box = "flex w-full max-w-[460px] flex-col gap-[16px] rounded-[18px] border border-line bg-white p-8 shadow-[0_18px_40px_-24px_rgba(42,36,32,.35)]";
  const input = "h-11 rounded-[10px] border border-line-strong bg-paper px-3.5 text-sm text-ink outline-none focus:border-orange focus:bg-white";
  if (done)
    return (
      <div className={`${box} items-center text-center`}>
        <h2 className="font-head m-0 text-2xl font-semibold tracking-tight">Your mailbox is ready</h2>
        <p className="m-0 text-sm leading-relaxed text-ink-soft">
          <b>{done.email}</b> can receive mail now. We sent a link to <b>{recovery}</b>: open it to start sending.
        </p>
        <a href="/login" className="flex h-[46px] items-center justify-center rounded-[11px] bg-orange px-6 text-[15px] font-semibold text-white hover:bg-orange-press">
          Sign in
        </a>
      </div>
    );
  return (
    <form onSubmit={submit} className={box}>
      <div className="flex flex-col gap-1.5">
        <h2 className="font-head m-0 text-2xl font-semibold tracking-tight">Create your free mailbox</h2>
        <span className="text-sm text-muted">A personal mailbox, just for you. Free: 5 GB and 200 emails a day.</span>
      </div>
      {error && (
        <div role="alert" className="rounded-[10px] border border-orange-line bg-orange-soft px-3 py-2.5 text-[13px] text-orange-text">
          {error}
        </div>
      )}
      <label className="flex flex-col gap-1.5">
        <span className="text-[13px] font-semibold">Your name</span>
        <input className={input} required autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-[13px] font-semibold">Email address</span>
        <span className="flex h-11 items-center overflow-hidden rounded-[10px] border border-line-strong bg-paper focus-within:border-orange">
          <input className="h-full min-w-0 flex-1 bg-transparent px-3.5 text-sm outline-none" required autoComplete="username" value={local} onChange={(e) => setLocal(e.target.value.toLowerCase())} />
          <span className="flex h-full items-center border-l border-line-strong bg-sand px-3 text-sm text-ink-soft">@{domain}</span>
        </span>
        <span className="text-xs text-muted">Letters, numbers and dots. Some names, like admin or support, are reserved.</span>
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-[13px] font-semibold">Password</span>
        <input className={input} type="password" required minLength={12} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        <span className="text-xs text-muted">At least 12 characters.</span>
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-[13px] font-semibold">Recovery email</span>
        <input className={input} type="email" required value={recovery} onChange={(e) => setRecovery(e.target.value)} />
        <span className="text-xs text-muted">We send a link to confirm it. Until then your mailbox can receive but not send.</span>
      </label>
      <button type="submit" disabled={busy} className="h-[46px] rounded-[11px] bg-orange text-[15px] font-semibold text-white transition hover:bg-orange-press disabled:opacity-60">
        {busy ? "Creating..." : "Create my mailbox"}
      </button>
      <p className="m-0 border-t border-line pt-3.5 text-[13px] leading-relaxed text-ink-soft">
        Have your own domain, like <b>yourcompany.com</b>? Create this mailbox first, then use <b>Connect your domain</b> in Settings. That sets up your company as an organization.
      </p>
      <a href="/login" className="text-center text-[13px]">
        Already have a mailbox? Sign in
      </a>
    </form>
  );
}
