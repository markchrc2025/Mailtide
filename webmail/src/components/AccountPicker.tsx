"use client";
import { useEffect, useRef, useState } from "react";
import { api, avatarColors } from "@/lib/client";
import type { KnownAccount } from "@/lib/session";

const initials = (a: KnownAccount) =>
  ((a.name || a.email.split("@")[0]).split(/[\s._-]+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("") || "?").toUpperCase();

/** Pick an account, laid out like Microsoft's: one click on a signed-in account opens it; a signed-out one asks only for its password. */
export default function AccountPicker({ initial }: { initial: KnownAccount[] }) {
  const [list, setList] = useState(initial);
  const [menu, setMenu] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => !menuRef.current?.contains(e.target as Node) && setMenu(null);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setMenu(null);
    window.addEventListener("mousedown", close);
    window.addEventListener("keydown", esc);
    return () => (window.removeEventListener("mousedown", close), window.removeEventListener("keydown", esc));
  }, [menu]);

  async function pick(a: KnownAccount) {
    if (busy) return;
    setError("");
    if (!a.signedIn) return (window.location.href = `/login?add=1&email=${encodeURIComponent(a.email)}`);
    setBusy(a.email);
    try {
      const r = await api<{ ok: boolean; needPassword?: boolean }>("/api/auth/accounts", { method: "POST", body: JSON.stringify({ action: "switch", email: a.email }) });
      window.location.href = r.ok ? "/mail" : `/login?add=1&email=${encodeURIComponent(a.email)}`;
    } catch (e) {
      setError((e as Error).message);
      setBusy(null);
    }
  }

  async function act(action: "signout" | "forget", a: KnownAccount) {
    setMenu(null);
    setError("");
    try {
      await api("/api/auth/accounts", { method: "POST", body: JSON.stringify({ action, email: a.email }) });
      const r = await api<{ accounts: KnownAccount[] }>("/api/auth/accounts");
      if (!r.accounts.length) return (window.location.href = "/login?add=1");
      setList(r.accounts);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <main className="flex min-h-[100dvh] items-center justify-center p-4" style={{ background: "linear-gradient(160deg,#f6efe9,#efe6df 55%,#f7f2ee)" }}>
      <div className="w-full max-w-[440px] rounded bg-white shadow-[0_2px_6px_rgba(0,0,0,.08)]">
        <div className="px-11 pb-3.5 pt-9">
          <div className="flex items-center gap-2.5 text-[17px] font-semibold text-ink-soft">
            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-espresso">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
                <path d="M4 9l8 5 8-5M4 15c3 0 4-2 8-2s5 2 8 2" />
              </svg>
            </span>
            MailTide
          </div>
          <h1 className="m-0 mt-4 font-head text-2xl font-semibold">Pick an account</h1>
        </div>
        {error && (
          <div role="alert" className="mx-11 mb-2 rounded-[9px] border border-[#f2cfcb] bg-[#fbeceb] px-3 py-2 text-[13px] text-[#b23b2e]">
            {error}
          </div>
        )}
        <ul className="m-0 list-none p-0">
          {list.map((a, i) => {
            const [bg, fg] = avatarColors(a.email);
            return (
              <li key={a.email} className={`relative flex items-center border-dashed border-[#9a8f88] ${i === 0 ? "border-y" : "border-b"} ${a.active ? "bg-[#efe9e5]" : "hover:bg-[#f6f2ef]"}`}>
                <button onClick={() => pick(a)} disabled={!!busy} className="flex min-w-0 flex-1 items-center gap-3.5 py-3.5 pl-11 text-left disabled:opacity-60">
                  <span className="flex h-11 w-11 flex-none items-center justify-center rounded-full text-sm font-bold" style={a.signedIn ? { background: bg, color: fg } : { background: "#9aa0a6", color: "#fff" }}>
                    {initials(a)}
                  </span>
                  <span className="min-w-0">
                    <b className="block truncate text-[15px] font-medium">{a.name || a.email.split("@")[0]}</b>
                    <span className="block truncate text-[13px] text-ink-soft">{a.email}</span>
                    <span className={`block text-[12.5px] ${a.signedIn ? "text-ink" : "text-muted"}`}>{busy === a.email ? "Opening..." : a.signedIn ? "Signed in" : "Signed out"}</span>
                  </span>
                </button>
                <button aria-label={`Options for ${a.email}`} aria-expanded={menu === a.email} onClick={() => setMenu(menu === a.email ? null : a.email)} className="mr-7 flex h-9 w-9 items-center justify-center rounded text-ink-soft hover:bg-black/5">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                    <circle cx="12" cy="5" r="1.6" />
                    <circle cx="12" cy="12" r="1.6" />
                    <circle cx="12" cy="19" r="1.6" />
                  </svg>
                </button>
                {menu === a.email && (
                  <div ref={menuRef} role="menu" className="absolute right-7 top-[calc(100%-12px)] z-10 min-w-[190px] rounded bg-white py-1 text-sm shadow-[0_8px_24px_rgba(0,0,0,.16)]">
                    {a.signedIn && (
                      <button role="menuitem" onClick={() => act("signout", a)} className="block w-full px-4 py-2.5 text-left hover:bg-[#f3eee9]">
                        Sign out
                      </button>
                    )}
                    <button role="menuitem" onClick={() => act("forget", a)} className="block w-full px-4 py-2.5 text-left hover:bg-[#f3eee9]">
                      Forget this account
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        <a href="/login?add=1" className="flex items-center gap-3.5 px-11 pb-10 pt-3.5 text-[15px] text-ink no-underline hover:bg-[#f6f2ef]">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#e6e0dc] text-[26px] leading-none text-[#4a403a]">+</span>
          Use another account
        </a>
      </div>
    </main>
  );
}
