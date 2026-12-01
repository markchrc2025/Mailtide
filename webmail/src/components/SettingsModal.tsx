"use client";
import { useEffect, useState } from "react";
import PasswordPanel from "./PasswordPanel";
import type { SignatureData } from "@/lib/compose";
import { Close, Contacts, Mail } from "./Icons";
import { SignaturePanel } from "./SignatureSettings";

export type SettingsPage = "signatures" | "layout" | "domains" | "password";
type Toggle = { label: string; hint: string; on: boolean; set: (v: boolean) => void };

const TREE: { key: string; label: string; icon: React.ReactNode; pages: { key: SettingsPage; label: string }[] }[] = [
  { key: "account", label: "Account", icon: <Contacts size={17} />, pages: [{ key: "signatures", label: "Signatures" }, { key: "password", label: "Password" }, { key: "domains", label: "Your domains" }] },
  { key: "mail", label: "Mail", icon: <Mail size={17} />, pages: [{ key: "layout", label: "Layout" }] },
];

/**
 * Settings as a window over the mail screen: sections on the left, their pages beside them,
 * and the chosen page on the right. The email being written stays open underneath.
 */
export default function SettingsModal({
  email,
  page,
  onPage,
  onClose,
  onSignatures,
  layout,
}: {
  email: string;
  page: SettingsPage;
  onPage: (p: SettingsPage) => void;
  onClose: () => void;
  onSignatures: (d: SignatureData) => void;
  layout: Toggle[];
}) {
  const section = TREE.find((t) => t.pages.some((p) => p.key === page)) ?? TREE[0];
  const [open, setOpen] = useState(section.key);
  useEffect(() => setOpen(section.key), [section.key]);
  const shown = TREE.find((t) => t.key === open) ?? section;
  const title = TREE.flatMap((t) => t.pages).find((p) => p.key === page)?.label ?? "Settings";
  const item = (on: boolean) => `flex h-[38px] w-full flex-none items-center gap-2.5 rounded-lg px-3 text-left text-sm ${on ? "bg-[#FBF3EE] font-semibold shadow-[inset_3px_0_0_#E8693A]" : "text-ink hover:bg-paper"}`;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[rgba(46,36,28,.42)] p-3 md:p-8" onMouseDown={(e) => e.target === e.currentTarget && onClose()} onKeyDown={(e) => e.key === "Escape" && onClose()}>
      <div role="dialog" aria-modal="true" aria-label="Settings" className="flex h-full max-h-[820px] w-full max-w-[1180px] flex-col overflow-hidden rounded-2xl bg-white shadow-[0_24px_60px_rgba(46,36,28,.3)] md:flex-row">
        <nav aria-label="Settings sections" className="flex flex-none flex-col gap-0.5 border-b border-line bg-bg px-3 py-4 md:w-[210px] md:border-b-0 md:border-r">
          <b className="px-2 pb-3 font-head text-xl font-semibold">Settings</b>
          {TREE.map((t) => (
            <button
              key={t.key}
              aria-current={shown.key === t.key}
              onClick={() => {
                setOpen(t.key);
                onPage(t.pages[0].key);
              }}
              className={item(shown.key === t.key)}
            >
              <span className="flex text-ink-soft">{t.icon}</span>
              {t.label}
            </button>
          ))}
        </nav>
        <nav aria-label={`${shown.label} pages`} className="flex flex-none flex-col gap-0.5 border-b border-line bg-paper px-3 py-4 md:w-[200px] md:border-b-0 md:border-r md:pt-[62px]">
          {shown.pages.map((p) => (
            <button key={p.key} aria-current={page === p.key ? "page" : undefined} onClick={() => onPage(p.key)} className={item(page === p.key)}>
              {p.label}
            </button>
          ))}
        </nav>
        <section className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="flex flex-none items-center border-b border-line px-6 py-3.5">
            <h1 className="m-0 flex-1 font-head text-xl font-semibold">{title}</h1>
            <button autoFocus onClick={onClose} aria-label="Close settings" className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-soft hover:bg-bg hover:text-ink">
              <Close size={19} />
            </button>
          </div>
          <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-6 py-5">
            {page === "signatures" && <SignaturePanel email={email} onChanged={onSignatures} />}
            {page === "password" && <PasswordPanel />}
            {page === "domains" && (
              <div className="flex max-w-[640px] flex-col gap-3">
                <p className="m-0 text-sm leading-relaxed text-ink-soft">
                  Mail on your own domain, for you and your team. Connecting a domain creates an organization for it, with you as Org Owner. Your personal mailbox stays as it is. If your mailbox already belongs to an organization, its admins add domains in the Admin Console.
                </p>
                <a href="/connect" className="inline-flex h-10 w-fit items-center rounded-[9px] bg-orange px-4 text-sm font-semibold text-white no-underline hover:bg-orange-press">
                  Connect your domain
                </a>
              </div>
            )}
            {page === "layout" && (
              <div className="flex max-w-[640px] flex-col gap-3">
                {layout.map((t) => (
                  <label key={t.label} className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-line px-4 py-3">
                    <span>
                      <b className="block text-sm font-semibold">{t.label}</b>
                      <span className="text-[13px] text-muted">{t.hint}</span>
                    </span>
                    <input type="checkbox" checked={t.on} onChange={(e) => t.set(e.target.checked)} className="h-4 w-4 flex-none accent-[#E8693A]" />
                  </label>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
