"use client";
// Settings pages added in stages 2 to 4 (MTD-124): the rest of General, Mail, Calendar and People,
// the pages that change the mail server (automatic replies, forwarding, rules, junk email, POP),
// and storage, categories and templates.
import { useCallback, useEffect, useState } from "react";
import { api, fileSize } from "@/lib/client";
import { COLORS, catKey, type Category, type FormatRule, type Prefs } from "@/lib/prefdefs";
import { EMPTY_FILTERS, type MailFilters, type Rule, type RuleAction } from "@/lib/sievegen";
import { askConfirm } from "./Dialogs";
import { Dropdown } from "./Ribbon";

type Set = (c: Partial<Prefs>) => void;
type FolderLite = { path: string; name: string; role: string };

// ---- shared controls --------------------------------------------------------

export function Section({ title, hint, children }: { title?: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="flex max-w-[680px] flex-col gap-1.5 pb-5">
      {title && <h3 className="m-0 font-head text-[15px] font-semibold">{title}</h3>}
      {hint && <p className="m-0 text-[13px] leading-relaxed text-ink-soft">{hint}</p>}
      {children}
    </section>
  );
}

export function Toggle({ on, label, hint, set }: { on: boolean; label: string; hint?: string; set: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 py-1.5">
      <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => set(!on)} className={`relative mt-0.5 h-[19px] w-[34px] flex-none rounded-full transition-colors ${on ? "bg-orange" : "bg-[#cfc6c0]"}`}>
        <span className={`absolute top-[2px] h-[15px] w-[15px] rounded-full bg-white transition-all ${on ? "left-[17px]" : "left-[2px]"}`} />
      </button>
      <span>
        <span className="block text-sm">{label}</span>
        {hint && <span className="block text-[12.5px] text-muted">{hint}</span>}
      </span>
    </label>
  );
}

export function Radios<T extends string | number>({ name, value, options, set }: { name: string; value: T; options: [T, string][]; set: (v: T) => void }) {
  return (
    <div role="radiogroup" aria-label={name} className="flex flex-col gap-0.5">
      {options.map(([v, l]) => (
        <label key={String(v)} className="flex cursor-pointer items-center gap-2.5 py-1 text-sm">
          <input type="radio" name={name} checked={value === v} onChange={() => set(v)} className="h-4 w-4 accent-[#E8693A]" />
          {l}
        </label>
      ))}
    </div>
  );
}

export function Select({ label, value, options, set, width = 360 }: { label: string; value: string; options: readonly (readonly [string, string])[]; set: (v: string) => void; width?: number }) {
  return (
    <div className="flex flex-col gap-1 text-sm" style={{ maxWidth: width }}>
      {label && <span className="font-semibold">{label}</span>}
      <Dropdown label={label || "Choose"} value={value} options={options.map(([v, l]) => ({ value: v, label: l }))} onChange={set} className="w-full" />
    </div>
  );
}

const input = "h-10 rounded-[9px] border border-line-strong bg-white px-3 text-sm outline-none focus:border-orange";
const btn = "inline-flex h-9 w-fit items-center rounded-[9px] border border-line-strong bg-white px-3.5 text-sm font-semibold hover:bg-bg disabled:opacity-50";
const btnPrimary = "inline-flex h-9 w-fit items-center rounded-[9px] bg-orange px-4 text-sm font-semibold text-white hover:bg-orange-press disabled:opacity-60";

function Note({ tone, children }: { tone: "ok" | "error"; children: React.ReactNode }) {
  return (
    <div role={tone === "error" ? "alert" : "status"} className={`w-fit rounded-[9px] border px-3 py-2 text-[13px] ${tone === "error" ? "border-[#f2cfcb] bg-[#fbeceb] text-[#b23b2e]" : "border-[#cfe8d9] bg-[#e9f5ee] text-[#2f7d4f]"}`}>
      {children}
    </div>
  );
}

function SaveBar({ busy, dirty, onSave, onDiscard, msg }: { busy: boolean; dirty: boolean; onSave: () => void; onDiscard: () => void; msg: { tone: "ok" | "error"; text: string } | null }) {
  return (
    <div className="flex flex-col gap-2 pt-1">
      {msg && <Note tone={msg.tone}>{msg.text}</Note>}
      <div className="flex gap-2">
        <button className={btnPrimary} disabled={busy || !dirty} onClick={onSave}>
          {busy ? "Saving..." : "Save"}
        </button>
        <button className={btn} disabled={busy || !dirty} onClick={onDiscard}>
          Discard
        </button>
      </div>
    </div>
  );
}

// ---- General ---------------------------------------------------------------

export function NotificationsPage({ p, set }: { p: Prefs; set: Set }) {
  const [perm, setPerm] = useState<string>(typeof Notification !== "undefined" ? Notification.permission : "unsupported");
  async function choose(v: Prefs["newMailAlert"]) {
    set({ newMailAlert: v });
    if (v === "browser" && typeof Notification !== "undefined" && Notification.permission === "default") setPerm(await Notification.requestPermission());
  }
  return (
    <>
      <Section title="New email" hint="How MailTide tells you about new email in your Inbox.">
        <Radios
          name="Notification style"
          value={p.newMailAlert}
          options={[
            ["alert", "Alert: a note in the corner of MailTide"],
            ["browser", "Browser: a notification from your browser, also when MailTide is in another tab"],
            ["none", "None"],
          ]}
          set={choose}
        />
        {p.newMailAlert === "browser" && perm === "denied" && <Note tone="error">Your browser blocks notifications from MailTide. Allow them in the browser's site settings.</Note>}
        {p.newMailAlert === "browser" && perm === "unsupported" && <Note tone="error">This browser can't show notifications. MailTide shows an alert instead.</Note>}
      </Section>
      <Section title="Sound">
        <Toggle on={p.sound} label="Play a sound for new email" set={(v) => set({ sound: v })} />
      </Section>
    </>
  );
}

export function PrivacyPage({ p, set }: { p: Prefs; set: Set }) {
  return (
    <Section title="Suggested people" hint="When you type in To, Cc or Bcc, MailTide suggests your contacts, your organization and shared mailboxes. It can also suggest people you've emailed before.">
      <Toggle on={p.suggestRecent} label="Suggest people I've emailed before" set={(v) => set({ suggestRecent: v })} />
    </Section>
  );
}

// ---- Mail ------------------------------------------------------------------

export function ReadingPanePage({ p, set }: { p: Prefs; set: Set }) {
  return (
    <>
      <Section title="Conversations" hint="How do you want the emails in a conversation ordered?">
        <Radios
          name="Conversation order"
          value={p.threadOrder}
          options={[
            ["newest", "Newest on top"],
            ["oldest", "Newest on bottom"],
          ]}
          set={(v) => set({ threadOrder: v })}
        />
      </Section>
      <Section title="After moving or deleting" hint="What happens when you move or delete the email you are reading?">
        <Radios
          name="After moving or deleting"
          value={p.afterMove}
          options={[
            ["next", "Open the next item"],
            ["previous", "Open the previous item"],
            ["list", "Return to the message list"],
          ]}
          set={(v) => set({ afterMove: v })}
        />
      </Section>
    </>
  );
}

export function ComposePage({ p, set }: { p: Prefs; set: Set }) {
  return (
    <>
      <Section title="Message format">
        <Toggle on={p.alwaysBcc} label="Always show Bcc" set={(v) => set({ alwaysBcc: v })} />
      </Section>
      <Section title="Undo send" hint="How long you can select Undo after you send an email. The email waits in the window and goes when the time is up.">
        <Select
          label=""
          value={String(p.undoSend)}
          width={220}
          options={[
            ["0", "Off"],
            ["5", "5 seconds"],
            ["10", "10 seconds"],
            ["20", "20 seconds"],
            ["30", "30 seconds"],
          ]}
          set={(v) => set({ undoSend: Number(v) as Prefs["undoSend"] })}
        />
      </Section>
      <Section title="Missing attachments">
        <Toggle on={p.warnAttach} label="Warn me when I send an email that may be missing an attachment" hint='For example, when it says "attached" but nothing is attached.' set={(v) => set({ warnAttach: v })} />
      </Section>
    </>
  );
}

export function MessageHandlingPage({ p, set }: { p: Prefs; set: Set }) {
  return (
    <>
      <Section title="Mark as read">
        <Radios
          name="Mark as read"
          value={p.markRead}
          options={[
            ["open", "Mark emails as read as soon as they're opened"],
            ["delay", "Mark emails as read after 5 seconds"],
            ["never", "Don't mark emails as read by themselves"],
          ]}
          set={(v) => set({ markRead: v })}
        />
      </Section>
      <Section title="When signing out">
        <Toggle on={p.emptyTrashOnSignOut} label="Empty my Trash folder" hint="Emails in Trash are deleted for good when you sign out of MailTide." set={(v) => set({ emptyTrashOnSignOut: v })} />
      </Section>
    </>
  );
}

export function FormattingPage({ p, set }: { p: Prefs; set: Set }) {
  const [field, setField] = useState<FormatRule["field"]>("from");
  const [contains, setContains] = useState("");
  const [color, setColor] = useState<string>(COLORS[0]);
  function add() {
    if (!contains.trim()) return;
    set({ formatRules: [...p.formatRules, { field, contains: contains.trim(), color }] });
    setContains("");
  }
  return (
    <Section hint="Colour emails in your message list that match a rule. The first matching rule wins.">
      {p.formatRules.length === 0 && <p className="m-0 text-sm text-muted">You don't have any conditional formatting rules yet.</p>}
      {p.formatRules.map((r, i) => (
        <div key={i} className="flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm">
          <span className="h-3.5 w-3.5 flex-none rounded" style={{ background: r.color }} />
          <span className="flex-1">
            {r.field === "from" ? "From" : "Subject"} includes <b>{r.contains}</b>
          </span>
          <button className="text-[13px] font-semibold text-orange-text hover:underline" onClick={() => set({ formatRules: p.formatRules.filter((_, j) => j !== i) })}>
            Remove
          </button>
        </div>
      ))}
      <div className="mt-2 flex flex-wrap items-end gap-2">
        <Select
          label="When"
          value={field}
          width={150}
          options={[
            ["from", "From"],
            ["subject", "Subject"],
          ]}
          set={(v) => setField(v as FormatRule["field"])}
        />
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-semibold">includes</span>
          <input value={contains} onChange={(e) => setContains(e.target.value)} maxLength={100} className={`${input} w-[220px]`} placeholder="a name, address or word" />
        </label>
        <div className="flex flex-col gap-1 text-sm">
          <span className="font-semibold">Colour</span>
          <Swatches value={color} set={setColor} />
        </div>
        <button className={btnPrimary} onClick={add} disabled={!contains.trim()}>
          Add rule
        </button>
      </div>
    </Section>
  );
}

function Swatches({ value, set }: { value: string; set: (c: string) => void }) {
  return (
    <div className="flex h-10 items-center gap-1.5">
      {COLORS.map((c) => (
        <button key={c} type="button" aria-label={`Colour ${c}`} aria-pressed={value === c} onClick={() => set(c)} className="h-6 w-6 rounded-md" style={{ background: c, outline: value === c ? "2px solid #2a211d" : "none", outlineOffset: 2 }} />
      ))}
    </div>
  );
}

// ---- Calendar and People -----------------------------------------------------

const REMINDERS: [string, string][] = [
  ["-1", "None"],
  ["0", "At the start of the event"],
  ["5", "5 minutes before"],
  ["10", "10 minutes before"],
  ["15", "15 minutes before"],
  ["30", "30 minutes before"],
  ["60", "1 hour before"],
  ["120", "2 hours before"],
  ["1440", "1 day before"],
];

export function EventsPage({ p, set }: { p: Prefs; set: Set }) {
  return (
    <Section title="Events you create">
      <Select label="Default reminder" value={String(p.defaultReminder)} options={REMINDERS} set={(v) => set({ defaultReminder: Number(v) })} />
    </Section>
  );
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const hours = (h24: boolean): [string, string][] =>
  Array.from({ length: 24 }, (_, h) => [`${String(h).padStart(2, "0")}:00`, h24 ? `${String(h).padStart(2, "0")}:00` : h === 0 ? "12:00 AM" : h < 12 ? `${h}:00 AM` : h === 12 ? "12:00 PM" : `${h - 12}:00 PM`]);

export function WorkHoursPage({ p, set }: { p: Prefs; set: Set }) {
  const toggleDay = (d: number) => {
    const has = p.workDays.includes(d);
    if (has && p.workDays.length === 1) return;
    set({ workDays: has ? p.workDays.filter((x) => x !== d) : [...p.workDays, d].sort() });
  };
  return (
    <Section hint="Your work days set what Work week shows in Calendar. The calendar opens scrolled to the start of your work hours.">
      <div className="flex flex-wrap gap-1.5">
        {DAYS.map((d, i) => (
          <button key={d} type="button" aria-pressed={p.workDays.includes(i)} onClick={() => toggleDay(i)} className={`rounded-full border px-3 py-1 text-[13px] ${p.workDays.includes(i) ? "border-orange bg-[#FBF3EE] font-semibold text-orange-text" : "border-line-strong bg-white"}`}>
            {d}
          </button>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap items-end gap-3">
        <Select label="Start" value={p.workStart} options={hours(p.timeFormat === "24")} set={(v) => set({ workStart: v })} width={170} />
        <Select label="End" value={p.workEnd} options={hours(p.timeFormat === "24")} set={(v) => set({ workEnd: v })} width={170} />
      </div>
      {p.workEnd <= p.workStart && <Note tone="error">The end of your work hours is before the start.</Note>}
    </Section>
  );
}

export function PeoplePage({ p, set }: { p: Prefs; set: Set }) {
  return (
    <Section title="Display contacts as">
      <Radios
        name="Display contacts as"
        value={p.nameOrder}
        options={[
          ["first", "First name first (Christian Canlubo)"],
          ["last", "Last name first (Canlubo, Christian)"],
        ]}
        set={(v) => set({ nameOrder: v })}
      />
    </Section>
  );
}

// ---- Mail server pages: automatic replies, forwarding, rules ------------------

/** Loads and saves the mailbox's automatic replies, forwarding and rules together (one filter on the server). */
function useFilters() {
  const [saved, setSaved] = useState<MailFilters | null>(null);
  const [draft, setDraft] = useState<MailFilters>(EMPTY_FILTERS);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  useEffect(() => {
    api<{ filters: MailFilters }>("/api/account/filters").then(
      (r) => (setSaved(r.filters), setDraft(r.filters)),
      (e) => setMsg({ tone: "error", text: (e as Error).message }),
    );
  }, []);
  const save = useCallback(
    async (next?: MailFilters) => {
      setBusy(true);
      setMsg(null);
      try {
        const r = await api<{ filters: MailFilters }>("/api/account/filters", { method: "PUT", body: JSON.stringify({ filters: next ?? draft }) });
        setSaved(r.filters);
        setDraft(r.filters);
        setMsg({ tone: "ok", text: "Saved. The mail server uses it from now on." });
      } catch (e) {
        setMsg({ tone: "error", text: (e as Error).message });
      } finally {
        setBusy(false);
      }
    },
    [draft],
  );
  const dirty = !!saved && JSON.stringify(saved) !== JSON.stringify(draft);
  return { saved, draft, setDraft, busy, msg, save, dirty, discard: () => saved && (setDraft(saved), setMsg(null)) };
}

export function AutoReplyPage() {
  const f = useFilters();
  if (!f.saved) return <p className="text-sm text-muted">{f.msg?.text ?? "Loading..."}</p>;
  const a = f.draft.autoReply;
  const put = (c: Partial<MailFilters["autoReply"]>) => f.setDraft({ ...f.draft, autoReply: { ...a, ...c } });
  return (
    <Section hint="Let people know you're away. The mail server sends the reply, so it works even when MailTide is closed. Each person gets it at most once a day.">
      <Toggle on={a.on} label="Automatic replies on" set={(v) => put({ on: v })} />
      <Toggle on={a.useDates} label="Send replies only during a time period" set={(v) => put({ useDates: v })} />
      {a.useDates && (
        <div className="flex flex-wrap gap-3">
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-semibold">Start</span>
            <input type="date" value={a.from} onChange={(e) => put({ from: e.target.value })} className={input} />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-semibold">End</span>
            <input type="date" value={a.to} onChange={(e) => put({ to: e.target.value })} className={input} />
          </label>
        </div>
      )}
      <label className="mt-2 flex flex-col gap-1 text-sm">
        <span className="font-semibold">Subject</span>
        <input value={a.subject} onChange={(e) => put({ subject: e.target.value })} maxLength={200} className={input} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-semibold">Message</span>
        <textarea value={a.message} onChange={(e) => put({ message: e.target.value })} maxLength={4000} rows={6} className="rounded-[9px] border border-line-strong bg-white p-3 text-sm outline-none focus:border-orange" placeholder="Thank you for your email. I'm away until ..." />
      </label>
      <Toggle on={a.outside} label="Send replies outside my organization" hint={a.outside ? "Everyone who emails you gets the reply." : "Only people in your organization get the reply."} set={(v) => put({ outside: v })} />
      <SaveBar busy={f.busy} dirty={f.dirty} onSave={() => f.save()} onDiscard={f.discard} msg={f.msg} />
    </Section>
  );
}

export function ForwardingPage() {
  const f = useFilters();
  if (!f.saved) return <p className="text-sm text-muted">{f.msg?.text ?? "Loading..."}</p>;
  const w = f.draft.forward;
  const put = (c: Partial<MailFilters["forward"]>) => f.setDraft({ ...f.draft, forward: { ...w, ...c } });
  return (
    <Section hint="Forward your email to another address. The mail server forwards it, so it works even when MailTide is closed.">
      <Toggle on={w.on} label="Enable forwarding" set={(v) => put({ on: v })} />
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-semibold">Forward my email to</span>
        <input type="email" value={w.to} onChange={(e) => put({ to: e.target.value })} maxLength={254} className={`${input} max-w-[360px]`} placeholder="name@example.com" />
      </label>
      <Toggle on={w.keepCopy} label="Keep a copy of forwarded messages" hint={w.keepCopy ? "Forwarded emails also stay in this mailbox." : "Forwarded emails don't stay in this mailbox."} set={(v) => put({ keepCopy: v })} />
      <SaveBar busy={f.busy} dirty={f.dirty} onSave={() => f.save()} onDiscard={f.discard} msg={f.msg} />
    </Section>
  );
}

const ACTION_LABEL: Record<RuleAction["kind"], string> = { move: "Move to folder", read: "Mark as read", flag: "Star it", forward: "Forward to", delete: "Move to Trash" };

export function RulesPage({ folders }: { folders: FolderLite[] }) {
  const f = useFilters();
  const [editing, setEditing] = useState<{ i: number; r: Rule } | null>(null);
  if (!f.saved) return <p className="text-sm text-muted">{f.msg?.text ?? "Loading..."}</p>;
  const rules = f.draft.rules;
  const saveRules = (next: Rule[]) => {
    const all = { ...f.draft, rules: next };
    f.setDraft(all);
    f.save(all);
  };
  const blank: Rule = { name: "", on: true, match: "all", conds: [{ field: "from", contains: "" }], actions: [{ kind: "move", value: folders.find((x) => x.role === "archive")?.path ?? "" }], stop: true };
  if (editing) return <RuleEditor rule={editing.r} folders={folders} busy={f.busy} onCancel={() => setEditing(null)} onSave={(r) => (saveRules(editing.i < 0 ? [...rules, r] : rules.map((x, j) => (j === editing.i ? r : x))), setEditing(null))} />;
  return (
    <Section hint="Rules tell the mail server what to do with email as it arrives. They run from top to bottom, also when MailTide is closed.">
      {f.msg && <Note tone={f.msg.tone}>{f.msg.text}</Note>}
      <button className={btnPrimary} onClick={() => setEditing({ i: -1, r: blank })}>
        Add rule
      </button>
      {rules.length === 0 && <p className="m-0 mt-2 text-sm text-muted">You haven't created any rules yet.</p>}
      {rules.map((r, i) => (
        <div key={i} className="mt-1 flex items-center gap-3 rounded-lg border border-line px-3 py-2 text-sm">
          <Toggle on={r.on} label={r.on ? "On" : "Off"} set={(v) => saveRules(rules.map((x, j) => (j === i ? { ...x, on: v } : x)))} />
          <span className="flex-1">
            <b>{r.name}</b>
            <span className="block text-[12.5px] text-muted">
              {r.conds.map((c) => `${c.field} includes "${c.contains}"`).join(r.match === "any" ? " or " : " and ")} → {r.actions.map((x) => ACTION_LABEL[x.kind] + (x.value ? ` ${x.value}` : "")).join(", ")}
            </span>
          </span>
          <button className="text-[13px] font-semibold text-orange-text hover:underline" onClick={() => setEditing({ i, r })}>
            Edit
          </button>
          <button
            className="text-[13px] font-semibold text-orange-text hover:underline"
            onClick={async () => {
              if (await askConfirm({ title: `Delete the rule "${r.name}"?`, confirmLabel: "Delete", danger: true })) saveRules(rules.filter((_, j) => j !== i));
            }}
          >
            Delete
          </button>
        </div>
      ))}
    </Section>
  );
}

function RuleEditor({ rule, folders, busy, onSave, onCancel }: { rule: Rule; folders: FolderLite[]; busy: boolean; onSave: (r: Rule) => void; onCancel: () => void }) {
  const [r, setR] = useState<Rule>(rule);
  const [err, setErr] = useState("");
  const folderOpts = folders.map((x) => [x.path, x.name] as const);
  function done() {
    if (!r.name.trim()) return setErr("Give the rule a name.");
    if (r.conds.some((c) => !c.contains.trim())) return setErr("Fill in what to look for.");
    if (r.actions.some((x) => (x.kind === "move" && !x.value) || (x.kind === "forward" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x.value || "")))) return setErr("Complete each action.");
    onSave(r);
  }
  return (
    <Section title={rule.name ? `Edit rule: ${rule.name}` : "Add a rule"}>
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-semibold">Name</span>
        <input value={r.name} onChange={(e) => setR({ ...r, name: e.target.value })} maxLength={80} className={`${input} max-w-[360px]`} placeholder="For example: Bills" />
      </label>
      <div className="mt-2 text-sm font-semibold">When an email arrives and</div>
      <Radios
        name="Match"
        value={r.match}
        options={[
          ["all", "all of these are true"],
          ["any", "any of these is true"],
        ]}
        set={(v) => setR({ ...r, match: v })}
      />
      {r.conds.map((c, i) => (
        <div key={i} className="flex flex-wrap items-end gap-2">
          <Select
            label=""
            value={c.field}
            width={140}
            options={[
              ["from", "From"],
              ["to", "To"],
              ["subject", "Subject"],
            ]}
            set={(v) => setR({ ...r, conds: r.conds.map((x, j) => (j === i ? { ...x, field: v as typeof c.field } : x)) })}
          />
          <input value={c.contains} onChange={(e) => setR({ ...r, conds: r.conds.map((x, j) => (j === i ? { ...x, contains: e.target.value } : x)) })} maxLength={200} className={`${input} w-[240px]`} placeholder="includes" />
          {r.conds.length > 1 && (
            <button className="h-10 text-[13px] font-semibold text-orange-text hover:underline" onClick={() => setR({ ...r, conds: r.conds.filter((_, j) => j !== i) })}>
              Remove
            </button>
          )}
        </div>
      ))}
      {r.conds.length < 10 && (
        <button className={btn} onClick={() => setR({ ...r, conds: [...r.conds, { field: "subject", contains: "" }] })}>
          Add a condition
        </button>
      )}
      <div className="mt-3 text-sm font-semibold">Do the following</div>
      {r.actions.map((x, i) => (
        <div key={i} className="flex flex-wrap items-end gap-2">
          <Select
            label=""
            value={x.kind}
            width={180}
            options={Object.entries(ACTION_LABEL) as [string, string][]}
            set={(v) => setR({ ...r, actions: r.actions.map((y, j) => (j === i ? { kind: v as RuleAction["kind"], value: v === "move" ? (folderOpts[0]?.[0] ?? "") : "" } : y)) })}
          />
          {x.kind === "move" && <Select label="" value={x.value || ""} width={220} options={folderOpts} set={(v) => setR({ ...r, actions: r.actions.map((y, j) => (j === i ? { ...y, value: v } : y)) })} />}
          {x.kind === "forward" && <input type="email" value={x.value || ""} onChange={(e) => setR({ ...r, actions: r.actions.map((y, j) => (j === i ? { ...y, value: e.target.value } : y)) })} className={`${input} w-[240px]`} placeholder="name@example.com" />}
          {r.actions.length > 1 && (
            <button className="h-10 text-[13px] font-semibold text-orange-text hover:underline" onClick={() => setR({ ...r, actions: r.actions.filter((_, j) => j !== i) })}>
              Remove
            </button>
          )}
        </div>
      ))}
      {r.actions.length < 6 && (
        <button className={btn} onClick={() => setR({ ...r, actions: [...r.actions, { kind: "read" }] })}>
          Add an action
        </button>
      )}
      <Toggle on={r.stop} label="Stop processing more rules" set={(v) => setR({ ...r, stop: v })} />
      <Toggle on={r.on} label="Rule is on" hint="Off keeps the rule but the mail server skips it." set={(v) => setR({ ...r, on: v })} />
      {err && <Note tone="error">{err}</Note>}
      <div className="flex gap-2">
        <button className={btnPrimary} disabled={busy} onClick={done}>
          Save rule
        </button>
        <button className={btn} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </Section>
  );
}

// ---- Junk email and Sync email -----------------------------------------------

type Junk = { level: "standard" | "strict"; safe: { id: number; value: string }[]; blocked: { id: number; value: string }[] };

export function JunkPage() {
  const [j, setJ] = useState<Junk | null>(null);
  const [tab, setTab] = useState<"safe" | "blocked">("safe");
  const [value, setValue] = useState("");
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api<Junk>("/api/account/junk").then(setJ, (e) => setMsg({ tone: "error", text: (e as Error).message }));
  }, []);
  async function send(body: unknown, ok: string) {
    setBusy(true);
    setMsg(null);
    try {
      setJ(await api<Junk>("/api/account/junk", { method: "POST", body: JSON.stringify(body) }));
      setMsg({ tone: "ok", text: ok });
      return true;
    } catch (e) {
      setMsg({ tone: "error", text: (e as Error).message });
      return false;
    } finally {
      setBusy(false);
    }
  }
  if (!j) return <p className="text-sm text-muted">{msg?.text ?? "Loading..."}</p>;
  const list = tab === "safe" ? j.safe : j.blocked;
  return (
    <>
      <Section title="Incoming mail handling" hint="How strictly the spam filter treats new email.">
        <Radios
          name="Junk level"
          value={j.level}
          options={[
            ["standard", "Standard: email that is likely junk goes to the Junk folder"],
            ["strict", "Strict: more email goes to Junk; check the Junk folder more often"],
          ]}
          set={(v) => send({ level: v }, "Saved.")}
        />
      </Section>
      <Section title="Senders">
        <div className="flex gap-2">
          {(["safe", "blocked"] as const).map((t) => (
            <button key={t} className={tab === t ? btnPrimary : btn} onClick={() => setTab(t)}>
              {t === "safe" ? "Safe senders and domains" : "Blocked senders and domains"}
            </button>
          ))}
        </div>
        <p className="m-0 text-[13px] text-ink-soft">{tab === "safe" ? "Email from these senders never goes to Junk." : "Email from these senders always goes to Junk."}</p>
        <div className="flex flex-wrap gap-2">
          <input value={value} onChange={(e) => setValue(e.target.value)} className={`${input} w-[280px]`} placeholder="name@example.com or example.com" />
          <button className={btnPrimary} disabled={busy || !value.trim()} onClick={async () => (await send({ add: tab, value }, "Added.")) && setValue("")}>
            Add
          </button>
        </div>
        {list.length === 0 && <p className="m-0 text-sm text-muted">This list is empty.</p>}
        {list.map((x) => (
          <div key={x.id} className="flex items-center gap-2 rounded-lg border border-line px-3 py-1.5 text-sm">
            <span className="flex-1">{x.value}</span>
            <button className="text-[13px] font-semibold text-orange-text hover:underline" disabled={busy} onClick={() => send({ remove: x.id }, "Removed.")}>
              Remove
            </button>
          </div>
        ))}
        {msg && <Note tone={msg.tone}>{msg.text}</Note>}
      </Section>
    </>
  );
}

export function SyncPage({ email }: { email: string }) {
  const [pop, setPop] = useState<boolean | null>(null);
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  useEffect(() => {
    api<{ pop: boolean }>("/api/account/sync").then((r) => setPop(r.pop), () => setPop(false));
  }, []);
  async function change(v: boolean) {
    setMsg(null);
    try {
      const r = await api<{ pop: boolean }>("/api/account/sync", { method: "POST", body: JSON.stringify({ pop: v }) });
      setPop(r.pop);
      setMsg({ tone: "ok", text: "Saved." });
    } catch (e) {
      setMsg({ tone: "error", text: (e as Error).message });
    }
  }
  const rows: [string, string, string, string][] = [
    ["IMAP (receive)", "mx.sentire.solutions", "993", "SSL/TLS"],
    ["SMTP (send)", "mx.sentire.solutions", "587", "STARTTLS"],
    ["POP (receive)", "mx.sentire.solutions", "995", "SSL/TLS"],
  ];
  return (
    <>
      <Section title="Phones and other mail apps" hint="Settings for Outlook, Apple Mail and phone mail apps.">
        <div className="overflow-hidden rounded-xl border border-line">
          <table className="w-full text-sm">
            <thead className="bg-paper text-left text-[12.5px] text-ink-soft">
              <tr>
                <th className="px-3 py-2 font-semibold" />
                <th className="px-3 py-2 font-semibold">Server</th>
                <th className="px-3 py-2 font-semibold">Port</th>
                <th className="px-3 py-2 font-semibold">Security</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r[0]} className="border-t border-line">
                  {r.map((c, i) => (
                    <td key={i} className={`px-3 py-2 ${i === 0 ? "font-semibold" : ""}`}>
                      {c}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="m-0 text-[13px] text-ink-soft">
          Username: <b>{email}</b>. Password: your MailTide password.
        </p>
      </Section>
      <Section title="POP">
        {pop === null ? <p className="m-0 text-sm text-muted">Loading...</p> : <Toggle on={pop} label="Let devices and apps use POP" hint="Most phones use IMAP, which keeps mail in sync. Turn POP on only if an app needs it." set={change} />}
        {msg && <Note tone={msg.tone}>{msg.text}</Note>}
      </Section>
    </>
  );
}

// ---- Account: storage, categories, templates --------------------------------

// Folder names as people know them: the server calls the Inbox "INBOX".
const folderLabel = (f: { name: string; role: string }) => (f.role === "inbox" ? "Inbox" : f.role === "junk" ? "Spam" : f.name);

type Storage = { quota: number; used: number; folders: { path: string; name: string; role: string; size: number; count: number }[] };

export function StoragePage() {
  const [s, setS] = useState<Storage | null>(null);
  const [err, setErr] = useState("");
  const [emptying, setEmptying] = useState<Storage["folders"][number] | null>(null);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => api<Storage>("/api/account/storage").then(setS, (e) => setErr((e as Error).message)), []);
  useEffect(() => {
    load();
  }, [load]);
  if (!s) return <p className="text-sm text-muted">{err || "Counting your folders..."}</p>;
  const pct = s.quota ? Math.min(100, (s.used / s.quota) * 100) : 0;
  async function empty() {
    if (!emptying) return;
    setBusy(true);
    setErr("");
    try {
      await api("/api/account/storage", { method: "POST", body: JSON.stringify({ folder: emptying.path, confirm: typed }) });
      setEmptying(null);
      setTyped("");
      await load();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Section hint={s.quota ? `You have ${fileSize(s.quota)} of storage for this mailbox, including attachments and emails in all folders.` : "Storage used by this mailbox, including attachments and emails in all folders."}>
        <div className="h-2.5 overflow-hidden rounded-full bg-bg">
          <div className="h-full rounded-full bg-orange" style={{ width: `${Math.max(pct, 1)}%` }} />
        </div>
        <span className="text-[13px] text-ink-soft">
          {fileSize(s.used)} used{s.quota ? ` of ${fileSize(s.quota)} (${pct.toFixed(1)}%)` : ""}
        </span>
      </Section>
      <Section title="Manage storage" hint="Emptying a folder frees space. The emails are deleted for good.">
        <div className="overflow-hidden rounded-xl border border-line">
          <table className="w-full text-sm">
            <thead className="bg-paper text-left text-[12.5px] text-ink-soft">
              <tr>
                <th className="px-3 py-2 font-semibold">Folder</th>
                <th className="px-3 py-2 font-semibold">Size</th>
                <th className="px-3 py-2 font-semibold">Emails</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {s.folders.map((f) => (
                <tr key={f.path} className="border-t border-line">
                  <td className="px-3 py-2">{folderLabel(f)}</td>
                  <td className="px-3 py-2">{fileSize(f.size)}</td>
                  <td className="px-3 py-2">{f.count}</td>
                  <td className="px-3 py-2 text-right">
                    {f.count > 0 && (
                      <button className={btn} onClick={() => (setEmptying(f), setTyped(""), setErr(""))}>
                        Empty
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {emptying && (
          <div className="mt-2 flex flex-col gap-2 rounded-xl border border-[#f2cfcb] bg-[#fdf6f5] p-3">
            <b className="text-sm">
              Delete {emptying.count === 1 ? "the 1 email" : `all ${emptying.count} emails`} in {folderLabel(emptying)} for good?
            </b>
            <span className="text-[13px] text-ink-soft">This can't be undone. Type the folder name, {folderLabel(emptying)}, to confirm.</span>
            <input value={typed} onChange={(e) => setTyped(e.target.value)} className={`${input} max-w-[260px]`} aria-label="Folder name" />
            <div className="flex gap-2">
              <button className="inline-flex h-9 items-center rounded-[9px] bg-[#b23b2e] px-4 text-sm font-semibold text-white disabled:opacity-50" disabled={busy || typed.trim().toLowerCase() !== folderLabel(emptying).toLowerCase()} onClick={empty}>
                {busy ? "Deleting..." : "Delete for good"}
              </button>
              <button className={btn} onClick={() => setEmptying(null)}>
                Cancel
              </button>
            </div>
          </div>
        )}
        {err && <Note tone="error">{err}</Note>}
      </Section>
    </>
  );
}

export function CategoriesPage({ p, set }: { p: Prefs; set: Set }) {
  const [name, setName] = useState("");
  const [color, setColor] = useState<string>(COLORS[0]);
  const [err, setErr] = useState("");
  const [edit, setEdit] = useState<number | null>(null);
  function add() {
    const n = name.trim();
    if (!n) return;
    if (p.categories.some((c, i) => i !== edit && catKey(c.name) === catKey(n))) return setErr("You already have a category with that name.");
    const next: Category[] = edit === null ? [...p.categories, { name: n, color }] : p.categories.map((c, i) => (i === edit ? { name: n, color } : c));
    set({ categories: next });
    setName("");
    setEdit(null);
    setErr("");
  }
  return (
    <Section hint="Categorize emails to track them by project, task or person. Pick a category with Categorize in the ribbon. Renaming a category doesn't change emails already marked with the old name.">
      {p.categories.map((c, i) => (
        <div key={i} className="flex items-center gap-2 rounded-lg border border-line px-3 py-1.5 text-sm">
          <span className="h-3.5 w-3.5 flex-none rounded" style={{ background: c.color }} />
          <span className="flex-1">{c.name}</span>
          <button className="text-[13px] font-semibold text-orange-text hover:underline" onClick={() => (setEdit(i), setName(c.name), setColor(c.color), setErr(""))}>
            Edit
          </button>
          <button
            className="text-[13px] font-semibold text-orange-text hover:underline"
            onClick={async () => {
              if (await askConfirm({ title: `Delete the category "${c.name}"?`, message: "Emails marked with it keep the mark, but it no longer shows.", confirmLabel: "Delete", danger: true })) set({ categories: p.categories.filter((_, j) => j !== i) });
            }}
          >
            Delete
          </button>
        </div>
      ))}
      <div className="mt-2 flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-semibold">{edit === null ? "New category" : "Category name"}</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} className={`${input} w-[220px]`} />
        </label>
        <Swatches value={color} set={setColor} />
        <button className={btnPrimary} disabled={!name.trim()} onClick={add}>
          {edit === null ? "Create" : "Save"}
        </button>
        {edit !== null && (
          <button className={btn} onClick={() => (setEdit(null), setName(""))}>
            Cancel
          </button>
        )}
      </div>
      {err && <Note tone="error">{err}</Note>}
    </Section>
  );
}

type Tpl = { uid: number; subject: string; preview: string };

export function TemplatesPage() {
  const [list, setList] = useState<Tpl[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const load = useCallback(() => api<{ templates: Tpl[] }>("/api/account/templates").then((r) => setList(r.templates), (e) => setMsg({ tone: "error", text: (e as Error).message })), []);
  useEffect(() => {
    load();
  }, [load]);
  async function save() {
    setMsg(null);
    try {
      await api("/api/account/templates", { method: "POST", body: JSON.stringify({ subject, body }) });
      setAdding(false);
      setSubject("");
      setBody("");
      await load();
      setMsg({ tone: "ok", text: "Template saved." });
    } catch (e) {
      setMsg({ tone: "error", text: (e as Error).message });
    }
  }
  async function remove(t: Tpl) {
    if (!(await askConfirm({ title: `Delete the template "${t.subject}"?`, confirmLabel: "Delete", danger: true }))) return;
    await api(`/api/account/templates?uid=${t.uid}`, { method: "DELETE" }).catch((e) => setMsg({ tone: "error", text: (e as Error).message }));
    await load();
  }
  return (
    <Section hint="Templates for emails you send often. To use one, open a new email and choose Insert template. They are kept in your Templates folder.">
      {!adding && (
        <button className={btnPrimary} onClick={() => setAdding(true)}>
          Add
        </button>
      )}
      {adding && (
        <div className="flex flex-col gap-2 rounded-xl border border-line p-3">
          <input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={200} className={input} placeholder="Subject" aria-label="Template subject" />
          <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={7} maxLength={20000} className="rounded-[9px] border border-line-strong bg-white p-3 text-sm outline-none focus:border-orange" placeholder="Template text" aria-label="Template text" />
          <div className="flex gap-2">
            <button className={btnPrimary} disabled={!subject.trim() || !body.trim()} onClick={save}>
              Save template
            </button>
            <button className={btn} onClick={() => setAdding(false)}>
              Cancel
            </button>
          </div>
        </div>
      )}
      {list === null && !msg && <p className="m-0 text-sm text-muted">Loading...</p>}
      {list?.length === 0 && !adding && <p className="m-0 text-sm text-muted">No templates added yet.</p>}
      {list?.map((t) => (
        <div key={t.uid} className="flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm">
          <span className="min-w-0 flex-1">
            <b className="block truncate">{t.subject}</b>
            <span className="block truncate text-[12.5px] text-muted">{t.preview}</span>
          </span>
          <button className="text-[13px] font-semibold text-orange-text hover:underline" onClick={() => remove(t)}>
            Delete
          </button>
        </div>
      ))}
      {msg && <Note tone={msg.tone}>{msg.text}</Note>}
    </Section>
  );
}
