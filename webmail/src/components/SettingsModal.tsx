"use client";
import { useEffect, useMemo, useState } from "react";
import PasswordPanel from "./PasswordPanel";
import type { SignatureData } from "@/lib/compose";
import { api } from "@/lib/client";
import { usePrefs } from "@/lib/prefs";
import type { Prefs } from "@/lib/prefdefs";
import { Close } from "./Icons";
import { SignaturePanel } from "./SignatureSettings";
import {
  AutoReplyPage,
  CategoriesPage,
  ComposePage,
  EventsPage,
  FormattingPage,
  ForwardingPage,
  JunkPage,
  MessageHandlingPage,
  NotificationsPage,
  PeoplePage,
  PrivacyPage,
  Radios,
  ReadingPanePage,
  RulesPage,
  Section,
  Select,
  StoragePage,
  SyncPage,
  TemplatesPage,
  Toggle,
  WorkHoursPage,
} from "./SettingsPages";

// Settings modelled on Outlook on the web (MTD-124, mockup approved 1 Dec 2026).
// Sections on the left, their pages beside them, the page on the right.
export type SettingsPage =
  | "account"
  | "password"
  | "shared"
  | "signatures"
  | "domains"
  | "language"
  | "appearance"
  | "accessibility"
  | "messagelist"
  | "folderpane"
  | "calview"
  | "autoreply"
  | "categories"
  | "storage"
  | "notifications"
  | "privacy"
  | "readingpane"
  | "compose"
  | "templates"
  | "rules"
  | "formatting"
  | "junk"
  | "sync"
  | "handling"
  | "forwarding"
  | "events"
  | "workhours"
  | "people";

type SectionKey = "account" | "general" | "mail" | "calendar" | "people";
type FolderLite = { path: string; name: string; role: string };
type SharedBox = { address: string; name: string; access: "read" | "sendas" | "full" };

const SECTIONS: { key: SectionKey; label: string; pages: { key: SettingsPage; label: string }[] }[] = [
  {
    key: "account",
    label: "Account",
    pages: [
      { key: "account", label: "Email account" },
      { key: "password", label: "Password" },
      { key: "shared", label: "Shared with me" },
      { key: "autoreply", label: "Automatic replies" },
      { key: "signatures", label: "Signatures" },
      { key: "categories", label: "Categories" },
      { key: "storage", label: "Storage" },
      { key: "domains", label: "Your domains" },
    ],
  },
  {
    key: "general",
    label: "General",
    pages: [
      { key: "language", label: "Language and time" },
      { key: "appearance", label: "Appearance" },
      { key: "notifications", label: "Notifications" },
      { key: "accessibility", label: "Accessibility" },
      { key: "privacy", label: "Privacy and data" },
    ],
  },
  {
    key: "mail",
    label: "Mail",
    pages: [
      { key: "messagelist", label: "Message list" },
      { key: "readingpane", label: "Reading pane" },
      { key: "folderpane", label: "Folder pane" },
      { key: "compose", label: "Compose" },
      { key: "templates", label: "Templates" },
      { key: "rules", label: "Rules" },
      { key: "formatting", label: "Conditional formatting" },
      { key: "junk", label: "Junk email" },
      { key: "sync", label: "Sync email" },
      { key: "handling", label: "Message handling" },
      { key: "forwarding", label: "Forwarding" },
    ],
  },
  {
    key: "calendar",
    label: "Calendar",
    pages: [
      { key: "calview", label: "View" },
      { key: "events", label: "Events and invitations" },
      { key: "workhours", label: "Work hours" },
    ],
  },
  { key: "people", label: "People", pages: [{ key: "people", label: "View" }] },
];

/** Simple line icons (24px grid, 1.5 stroke); the chosen section shows the filled one, as in Outlook. */
function SectionIcon({ k, on }: { k: SectionKey; on: boolean }) {
  const p = { width: 18, height: 18, viewBox: "0 0 24 24", fill: on ? "currentColor" : "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
  const cut = on ? "#fff" : "currentColor";
  if (k === "account")
    return (
      <svg {...p}>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 20c0-4 3.6-6 8-6s8 2 8 6" />
      </svg>
    );
  if (k === "general")
    return (
      <svg {...p}>
        <path d="M19.4 13.5a7.6 7.6 0 0 0 0-3l2-1.6-2-3.4-2.4 1a7.6 7.6 0 0 0-2.6-1.5L14 2.5h-4l-.4 2.5A7.6 7.6 0 0 0 7 6.5l-2.4-1-2 3.4 2 1.6a7.6 7.6 0 0 0 0 3l-2 1.6 2 3.4 2.4-1a7.6 7.6 0 0 0 2.6 1.5l.4 2.5h4l.4-2.5a7.6 7.6 0 0 0 2.6-1.5l2.4 1 2-3.4z" />
        <circle cx="12" cy="12" r="3.5" fill={on ? "#fff" : "none"} />
      </svg>
    );
  if (k === "mail")
    return (
      <svg {...p}>
        <rect x="3" y="5" width="18" height="14" rx="1.5" />
        <path d="M3.5 6.5 12 12.5l8.5-6" stroke={cut} fill="none" />
      </svg>
    );
  if (k === "people")
    return (
      <svg {...p}>
        <circle cx="9" cy="8.5" r="3.5" />
        <path d="M2.5 19.5c0-3.3 2.9-5 6.5-5s6.5 1.7 6.5 5" />
        <path d="M15.5 5.3a3.3 3.3 0 0 1 0 6.4M17.5 14.8c2.3.5 4 2 4 4.7" fill="none" />
      </svg>
    );
  return (
    <svg {...p}>
      <rect x="3.5" y="4.5" width="17" height="16" rx="2" />
      <path d="M3.5 9.5h17M8 3v3M16 3v3" stroke={cut} fill="none" />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4.5 4.5" />
    </svg>
  );
}




const ZONES = [
  ["Asia/Manila", "(UTC+08:00) Manila"],
  ["Asia/Singapore", "(UTC+08:00) Singapore, Kuala Lumpur"],
  ["Asia/Hong_Kong", "(UTC+08:00) Hong Kong"],
  ["Asia/Tokyo", "(UTC+09:00) Tokyo, Seoul"],
  ["Australia/Sydney", "(UTC+10:00) Sydney"],
  ["Asia/Dubai", "(UTC+04:00) Dubai"],
  ["Europe/London", "(UTC+00:00) London"],
  ["Europe/Brussels", "(UTC+01:00) Brussels, Paris, Berlin"],
  ["America/New_York", "(UTC-05:00) New York"],
  ["America/Los_Angeles", "(UTC-08:00) Los Angeles"],
  ["UTC", "(UTC) Coordinated Universal Time"],
] as const;


function AccountPage({ email, shared }: { email: string; shared: SharedBox[] }) {
  const [me, setMe] = useState<{ org: string | null; plan: string | null; role: string | null; personal: boolean } | null>(null);
  useEffect(() => {
    api<{ org: string | null; plan: string | null; role: string | null; personal: boolean }>("/api/me").then(setMe, () => null);
  }, []);
  return (
    <>
      <Section>
        {/* Label and value pairs that wrap, so nothing is cut off in a narrow window. */}
        <dl className="m-0 grid gap-x-6 gap-y-2 rounded-xl border border-line px-4 py-3 text-sm sm:grid-cols-[repeat(3,minmax(0,auto))]">
          {[
            ["Mailbox", email],
            ["Organization", me ? (me.personal ? "Personal account" : me.org || "-") : "..."],
            ["Plan", me ? me.plan || (me.personal ? "Free" : "-") : "..."],
          ].map(([k, v]) => (
            <div key={k} className="min-w-0">
              <dt className="text-[12.5px] font-semibold text-ink-soft">{k}</dt>
              <dd className="m-0 break-words font-semibold">{v}</dd>
            </div>
          ))}
        </dl>
        {me?.role && <p className="m-0 text-[13px] text-muted">Your role: {me.role}</p>}
      </Section>
      <Section title="Other mailboxes you can open" hint="Shared mailboxes you have access to. They show in your folder list.">
        {shared.length === 0 ? (
          <p className="m-0 text-sm text-muted">None yet.</p>
        ) : (
          shared.map((s) => (
            <div key={s.address} className="flex items-center gap-2 text-sm">
              {s.address}
              <span className="rounded-full bg-[#e6f3ea] px-2 py-px text-[11px] font-bold text-[#2f7d4f]">Shared</span>
            </div>
          ))
        )}
      </Section>
    </>
  );
}

const ACCESS: Record<SharedBox["access"], string> = { read: "Read", sendas: "Read and send as", full: "Full access" };

function SharedPage({ shared }: { shared: SharedBox[] }) {
  return (
    <Section hint="Shared mailboxes you have access to. An admin gives and removes access in the Admin Console.">
      {shared.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-sm text-muted">No mailboxes are shared with you yet.</div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-line">
          <table className="w-full text-sm">
            <thead className="bg-paper text-left text-[12.5px] text-ink-soft">
              <tr>
                <th className="px-3 py-2 font-semibold">Mailbox</th>
                <th className="px-3 py-2 font-semibold">Name</th>
                <th className="px-3 py-2 font-semibold">Your access</th>
              </tr>
            </thead>
            <tbody>
              {shared.map((s) => (
                <tr key={s.address} className="border-t border-line">
                  <td className="px-3 py-2.5">{s.address}</td>
                  <td className="px-3 py-2.5">{s.name}</td>
                  <td className="px-3 py-2.5">{ACCESS[s.access]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Section>
  );
}

function LanguagePage({ p, set }: { p: Prefs; set: (c: Partial<Prefs>) => void }) {
  const zones = ZONES.some(([z]) => z === p.timeZone) ? ZONES : ([[p.timeZone, p.timeZone], ...ZONES] as const);
  return (
    <Section>
      <Select label="Language (Country/Region)" value="en-PH" options={[["en-PH", "English (Philippines)"]]} set={() => null} />
      <div className="h-2" />
      <Select
        label="Date format (for example, December 1, 2026 is shown as)"
        value={p.dateFormat}
        options={[
          ["mdy", "12/1/2026"],
          ["dmy", "1/12/2026"],
          ["ymd", "2026-12-01"],
          ["mon", "Dec 1, 2026"],
        ]}
        set={(v) => set({ dateFormat: v as Prefs["dateFormat"] })}
      />
      <div className="h-2" />
      <Select
        label="Time format"
        value={p.timeFormat}
        options={[
          ["12", "1:01 PM - 11:59 PM"],
          ["24", "13:01 - 23:59"],
        ]}
        set={(v) => set({ timeFormat: v as Prefs["timeFormat"] })}
      />
      <div className="h-2" />
      <Select label="Time zone" value={p.timeZone} options={zones} set={(v) => set({ timeZone: v })} />
    </Section>
  );
}

function AppearancePage({ p, set }: { p: Prefs; set: (c: Partial<Prefs>) => void }) {
  return (
    <Section title="Ribbon" hint="How the toolbar above your mail is shown.">
      <Radios
        name="Ribbon"
        value={p.ribbon}
        options={[
          ["tall", "Tall ribbon: big buttons with a name under each group"],
          ["line", "Simplified ribbon: one line of buttons"],
        ]}
        set={(v) => set({ ribbon: v })}
      />
    </Section>
  );
}

const KEYS: [string, string][] = [
  ["c", "New email"],
  ["/ or Ctrl+K", "Search"],
  ["j / k", "Next and previous email"],
  ["e", "Archive"],
  ["#", "Delete"],
  ["Alt+P", "Pin or unpin"],
  ["Esc", "Close"],
];

function AccessibilityPage({ p, set }: { p: Prefs; set: (c: Partial<Prefs>) => void }) {
  return (
    <Section title="Keyboard shortcuts" hint="Do common tasks with the keyboard, or turn the shortcuts off.">
      <Toggle on={p.shortcuts} label="Use keyboard shortcuts" set={(v) => set({ shortcuts: v })} />
      <dl className="m-0 mt-1 grid max-w-[360px] grid-cols-[auto_1fr] gap-x-5 gap-y-1 text-[13px]">
        {KEYS.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className={`font-semibold ${p.shortcuts ? "" : "text-muted"}`}>{k}</dt>
            <dd className="m-0 text-ink-soft">{v}</dd>
          </div>
        ))}
      </dl>
    </Section>
  );
}

function MessageListPage({ p, set }: { p: Prefs; set: (c: Partial<Prefs>) => void }) {
  return (
    <>
      <Section title="Message organization" hint="How do you want your message list organized?">
        <Radios
          name="Message organization"
          value={p.conversations ? "c" : "n"}
          options={[
            ["c", "Group messages by conversation"],
            ["n", "Do not group messages"],
          ]}
          set={(v) => set({ conversations: v === "c" })}
        />
      </Section>
      <Section title="Preview text" hint="Show a line of each email under its subject?">
        <Radios
          name="Preview text"
          value={p.preview}
          options={[
            ["off", "Off"],
            ["1", "1 line"],
          ]}
          set={(v) => set({ preview: v })}
        />
      </Section>
      <Section title="Date headers">
        <Toggle on={p.dateHeaders} label="Show date headers" hint="Group the list under Today, Yesterday, This week and so on." set={(v) => set({ dateHeaders: v })} />
      </Section>
    </>
  );
}

function FolderPanePage({ p, set }: { p: Prefs; set: (c: Partial<Prefs>) => void }) {
  return (
    <Section title="Layout">
      <Toggle on={p.folderPaneOpen} label="Keep the folder pane open by default" set={(v) => set({ folderPaneOpen: v })} />
      <Toggle on={p.favorites} label="Show favourites" hint="Inbox, Sent and Drafts at the top of the folder pane." set={(v) => set({ favorites: v })} />
    </Section>
  );
}

function CalendarViewPage({ p, set }: { p: Prefs; set: (c: Partial<Prefs>) => void }) {
  return (
    <Section title="Calendar appearance">
      <Select
        label="Show the first day of the week as"
        value={String(p.weekStart)}
        options={[
          ["0", "Sunday"],
          ["1", "Monday"],
        ]}
        set={(v) => set({ weekStart: v === "1" ? 1 : 0 })}
      />
      <div className="h-2" />
      <Select
        label="Open the calendar in"
        value={p.calendarView}
        options={[
          ["auto", "Work week on weekdays, week on weekends"],
          ["day", "Day"],
          ["workweek", "Work week"],
          ["week", "Week"],
          ["month", "Month"],
        ]}
        set={(v) => set({ calendarView: v as Prefs["calendarView"] })}
      />
    </Section>
  );
}

/** Settings as a window over the mail screen. The email being written stays open underneath. */
export default function SettingsModal({
  email,
  page,
  onPage,
  onClose,
  onSignatures,
  shared,
  folders,
}: {
  email: string;
  page: SettingsPage;
  onPage: (p: SettingsPage) => void;
  onClose: () => void;
  onSignatures: (d: SignatureData) => void;
  shared: SharedBox[];
  folders: FolderLite[];
}) {
  const [prefs, setPrefs] = usePrefs();
  const [query, setQuery] = useState("");
  const section = SECTIONS.find((s) => s.pages.some((x) => x.key === page)) ?? SECTIONS[0];
  const [open, setOpen] = useState<SectionKey>(section.key);
  useEffect(() => setOpen(section.key), [section.key]);
  const shown = SECTIONS.find((s) => s.key === open) ?? section;
  const title = SECTIONS.flatMap((s) => s.pages).find((x) => x.key === page)?.label ?? "Settings";
  const found = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return null;
    return SECTIONS.flatMap((s) => s.pages.filter((x) => x.label.toLowerCase().includes(q) || s.label.toLowerCase().includes(q)).map((x) => ({ ...x, section: s.label })));
  }, [query]);
  const item = (on: boolean) =>
    `flex h-[38px] w-full flex-none items-center gap-2.5 rounded-lg px-3 text-left text-sm ${on ? "bg-[#FBF3EE] font-semibold shadow-[inset_3px_0_0_#E8693A]" : "text-ink hover:bg-white"}`;

  // Esc closes Settings wherever the focus is (even on the page body after an inner editor closes),
  // and never the email behind it (MTD-135). Menus, dialogs and the signature editor inside Settings
  // handle their own Esc first and stop it, so one Esc closes one thing.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      e.preventDefault();
      onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[rgba(46,36,28,.42)] p-3 md:p-8" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label="Settings" className="flex h-full max-h-[820px] w-full max-w-[1180px] flex-col overflow-hidden rounded-2xl bg-white shadow-[0_24px_60px_rgba(46,36,28,.3)] md:flex-row">
        <nav aria-label="Settings sections" className="no-scrollbar flex flex-none flex-col gap-0.5 overflow-y-auto border-b border-line bg-bg px-3 py-4 md:w-[220px] md:border-b-0 md:border-r">
          <b className="px-2 pb-3 font-head text-xl font-semibold">Settings</b>
          <label className="mx-1 mb-3 flex h-9 items-center gap-2 rounded-lg border border-line bg-white px-2.5 text-muted focus-within:border-orange">
            <SearchIcon />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search settings" aria-label="Search settings" className="min-w-0 flex-1 bg-transparent text-[13px] text-ink outline-none placeholder:text-muted" />
          </label>
          {SECTIONS.map((s) => (
            <button
              key={s.key}
              aria-current={!found && shown.key === s.key}
              onClick={() => {
                setQuery("");
                setOpen(s.key);
                onPage(s.pages[0].key);
              }}
              className={item(!found && shown.key === s.key)}
            >
              <span className={`flex ${!found && shown.key === s.key ? "text-orange" : "text-ink-soft"}`}>
                <SectionIcon k={s.key} on={!found && shown.key === s.key} />
              </span>
              {s.label}
            </button>
          ))}
        </nav>
        <nav aria-label={found ? "Search results" : `${shown.label} pages`} className="no-scrollbar flex flex-none flex-col gap-0.5 overflow-y-auto border-b border-line bg-paper px-3 py-4 md:w-[220px] md:border-b-0 md:border-r md:pt-[62px]">
          {found
            ? found.length === 0
              ? <span className="px-3 text-[13px] text-muted">No settings match.</span>
              : found.map((x) => (
                  <button key={x.key} onClick={() => (setQuery(""), onPage(x.key))} className={item(false)}>
                    <span className="flex flex-col leading-tight">
                      {x.label}
                      <span className="text-[11.5px] font-normal text-muted">{x.section}</span>
                    </span>
                  </button>
                ))
            : shown.pages.map((x) => (
                <button key={x.key} aria-current={page === x.key ? "page" : undefined} onClick={() => onPage(x.key)} className={item(page === x.key)}>
                  {x.label}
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
          <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto px-6 py-5">
            {page === "account" && <AccountPage email={email} shared={shared} />}
            {page === "password" && <PasswordPanel />}
            {page === "shared" && <SharedPage shared={shared} />}
            {page === "signatures" && <SignaturePanel email={email} onChanged={onSignatures} />}
            {page === "domains" && (
              <Section hint="Mail on your own domain, for you and your team. Connecting a domain creates an organization for it, with you as Org Owner. Your personal mailbox stays as it is. If your mailbox already belongs to an organization, its admins add domains in the Admin Console.">
                <a href="/connect" className="inline-flex h-10 w-fit items-center rounded-[9px] bg-orange px-4 text-sm font-semibold text-white no-underline hover:bg-orange-press">
                  Connect your domain
                </a>
              </Section>
            )}
            {page === "language" && <LanguagePage p={prefs} set={setPrefs} />}
            {page === "appearance" && <AppearancePage p={prefs} set={setPrefs} />}
            {page === "accessibility" && <AccessibilityPage p={prefs} set={setPrefs} />}
            {page === "messagelist" && <MessageListPage p={prefs} set={setPrefs} />}
            {page === "folderpane" && <FolderPanePage p={prefs} set={setPrefs} />}
            {page === "calview" && <CalendarViewPage p={prefs} set={setPrefs} />}
            {page === "autoreply" && <AutoReplyPage />}
            {page === "categories" && <CategoriesPage p={prefs} set={setPrefs} />}
            {page === "storage" && <StoragePage />}
            {page === "notifications" && <NotificationsPage p={prefs} set={setPrefs} />}
            {page === "privacy" && <PrivacyPage p={prefs} set={setPrefs} />}
            {page === "readingpane" && <ReadingPanePage p={prefs} set={setPrefs} />}
            {page === "compose" && <ComposePage p={prefs} set={setPrefs} />}
            {page === "templates" && <TemplatesPage />}
            {page === "rules" && <RulesPage folders={folders} />}
            {page === "formatting" && <FormattingPage p={prefs} set={setPrefs} />}
            {page === "junk" && <JunkPage />}
            {page === "sync" && <SyncPage email={email} />}
            {page === "handling" && <MessageHandlingPage p={prefs} set={setPrefs} />}
            {page === "forwarding" && <ForwardingPage />}
            {page === "events" && <EventsPage p={prefs} set={setPrefs} />}
            {page === "workhours" && <WorkHoursPage p={prefs} set={setPrefs} />}
            {page === "people" && <PeoplePage p={prefs} set={setPrefs} />}
          </div>
        </section>
      </div>
    </div>
  );
}
