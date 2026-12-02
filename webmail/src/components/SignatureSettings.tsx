"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/client";
import type { Signature, SignatureData } from "@/lib/compose";
import { askConfirm } from "./Dialogs";
import { Back, Close, Pen, Plus, Trash } from "./Icons";
import { Dropdown } from "./Ribbon";
import { Shell } from "./Shell";

type Box = { address: string; label: string; shared: boolean; manage: boolean };
type Data = SignatureData & { mailboxes: Box[]; teamDefaults: SignatureData["defaults"] };
type Editing = { id?: number; team: boolean; name: string; body: string; defaultNew: boolean; defaultReply: boolean };

const field = "h-[38px] rounded-lg border border-line-strong bg-white px-2.5 text-sm text-ink";
const dd = "h-[38px] w-full rounded-lg border border-line-strong bg-white px-2.5 text-sm font-normal text-ink hover:bg-paper";
const caption = "flex flex-col gap-1.5 text-[13px] font-semibold text-ink-soft";

/**
 * The signature settings themselves: the list, the defaults and the editor.
 * Shown inside the Settings window over the mail screen, and on the page /settings/signatures.
 */
export function SignaturePanel({ email, onChanged, showTitle = false }: { email: string; onChanged?: (d: SignatureData) => void; showTitle?: boolean }) {
  const [data, setData] = useState<Data | null>(null);
  const [mailbox, setMailbox] = useState(email.toLowerCase());
  const [editing, setEditing] = useState<Editing | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");

  useEffect(() => {
    api<Data>("/api/signatures").then(setData).catch((e) => setError((e as Error).message));
  }, []);

  const boxes = data?.mailboxes ?? [{ address: email.toLowerCase(), label: email, shared: false, manage: false }];
  const box = boxes.find((b) => b.address === mailbox) ?? boxes[0];
  const list = (data?.signatures ?? []).filter((s) => s.mailbox === mailbox);
  const teamList = list.filter((s) => s.team);
  const ownList = list.filter((s) => !s.team);
  const def = data?.defaults[mailbox] ?? { forNew: null, forReply: null };
  const teamDef = data?.teamDefaults[mailbox] ?? { forNew: null, forReply: null };
  const merge = (r: Data) => {
    setData(r);
    onChanged?.(r);
  };
  const emptyLabel = (teamId: number | null) => (teamId ? "Team default" : "No signature");

  async function setDefault(which: "forNew" | "forReply", value: string) {
    setError("");
    try {
      merge(await api<Data>("/api/signatures", { method: "PUT", body: JSON.stringify({ mailbox, [which]: value ? Number(value) : null }) }));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function save() {
    if (!editing) return;
    setFormError("");
    if (!editing.name.trim()) return setFormError("Give the signature a name.");
    if (!editing.body.trim()) return setFormError("Write the signature text.");
    setBusy(true);
    try {
      merge(await api<Data>("/api/signatures", { method: "POST", body: JSON.stringify({ ...editing, mailbox }) }));
      setEditing(null);
    } catch (e) {
      setFormError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(s: Signature) {
    if (!(await askConfirm({ title: `Delete "${s.name}"?`, message: "Emails already sent keep it. New emails will no longer offer it.", confirmLabel: "Delete", danger: true }))) return;
    setError("");
    try {
      merge(await api<Data>(`/api/signatures?id=${s.id}`, { method: "DELETE" }));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const badge = (t: string) => <span className="whitespace-nowrap rounded-[5px] bg-[#DDE7F3] px-1.5 py-0.5 text-[11.5px] font-semibold text-[#2F5B8A]">{t}</span>;
  const listSection = (title: string, items: Signature[], team: boolean) => {
    const d = team ? teamDef : def;
    const canEdit = !team || box.manage;
    return (
      <section className="overflow-hidden rounded-xl border border-line bg-white">
        <div className="flex flex-wrap items-center gap-3 px-3.5 py-2.5">
          <span className="flex-1 text-[13px] font-semibold text-ink-soft">{title}</span>
          {team && box.manage && (
            <button
              disabled={!data?.ready}
              onClick={() => {
                setFormError("");
                setEditing({ team: true, name: "", body: "", defaultNew: items.length === 0, defaultReply: items.length === 0 });
              }}
              className="flex h-8 items-center gap-1.5 rounded-lg border border-line-strong bg-white px-2.5 text-[13px] font-semibold hover:bg-paper disabled:opacity-50"
            >
              <Plus size={14} /> Add team signature
            </button>
          )}
        </div>
        {!data && !error && <div className="border-t border-line-faint px-3.5 py-4 text-[13px] text-muted">Loading...</div>}
        {data && items.length === 0 && (
          <div className="border-t border-line-faint px-3.5 py-5 text-center text-[13px] text-muted">
            {team
              ? box.manage
                ? "No team signature yet. Add one and every member's emails from this mailbox can start with it."
                : "No team signature yet. A member with Full access can add one."
              : "None yet. Add one and it can go into every new email by itself."}
          </div>
        )}
        <ul className="m-0 list-none p-0">
          {items.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-3 border-t border-line-faint px-3.5 py-3">
              <span className="flex min-w-[220px] flex-1 flex-col gap-0.5">
                <span className="flex flex-wrap items-center gap-2">
                  <b className="text-[14.5px] font-semibold">{s.name}</b>
                  {d.forNew === s.id && badge(team ? "Team default: new messages" : "New messages")}
                  {d.forReply === s.id && badge(team ? "Team default: replies and forwards" : "Replies and forwards")}
                </span>
                <span className="line-clamp-1 text-[13px] text-muted">{s.body.replace(/\s*\n\s*/g, ", ")}</span>
              </span>
              {canEdit && (
                <>
                  <button
                    aria-label={`Edit ${s.name}`}
                    title="Edit"
                    onClick={() => {
                      setFormError("");
                      setEditing({ id: s.id, team, name: s.name, body: s.body, defaultNew: d.forNew === s.id, defaultReply: d.forReply === s.id });
                    }}
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-soft hover:bg-bg hover:text-ink"
                  >
                    <Pen size={17} />
                  </button>
                  <button aria-label={`Delete ${s.name}`} title="Delete" onClick={() => remove(s)} className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-soft hover:bg-bg hover:text-ink">
                    <Trash size={17} />
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>
      </section>
    );
  };


  return (
    <>
          <div className="flex flex-col gap-[18px]">
            <div className="flex flex-wrap items-center gap-3">
              {showTitle ? (
                <h1 className="m-0 flex-1 font-head text-2xl font-semibold">Signatures</h1>
              ) : (
                <p className="m-0 min-w-[220px] flex-1 text-sm text-ink-soft">Add and change the signatures that can go into your emails, and choose which one new emails and replies start with.</p>
              )}
              <button
                disabled={!data?.ready}
                onClick={() => {
                  setFormError("");
                  setEditing({ team: false, name: "", body: "", defaultNew: list.length === 0, defaultReply: false });
                }}
                className="flex h-[38px] items-center gap-1.5 rounded-lg bg-orange px-3.5 text-sm font-semibold text-white hover:bg-orange-press disabled:opacity-50"
              >
                <Plus size={16} /> Add signature
              </button>
            </div>
            {error && (
              <div role="alert" className="rounded-lg border border-orange-line bg-orange-soft px-3 py-2 text-[13px] text-orange-text">
                {error}
              </div>
            )}
            {data && !data.ready && <div className="rounded-lg border border-line bg-paper px-3 py-2.5 text-[13px] text-ink-soft">Signatures are not available yet. Please try again later.</div>}
            {boxes.length > 1 && (
              <label className={`${caption} max-w-[420px]`}>
                Signatures for
                <Dropdown label="Signatures for" value={mailbox} onChange={setMailbox} className={dd} options={boxes.map((b) => ({ value: b.address, label: b.label, note: b.shared ? "Shared" : undefined }))} />
                <span className="font-normal text-muted">Each address you send from has its own signatures. A shared mailbox can also have team signatures, which every member can use.</span>
              </label>
            )}
            <section className="grid grid-cols-1 gap-4 rounded-xl border border-line bg-white px-[18px] py-4 sm:grid-cols-2">
              <label className={caption}>
                Default for new messages
                <Dropdown
                  label={"Default for new messages"}
                  value={String(def.forNew ?? "")}
                  disabled={!list.length}
                  onChange={(v) => setDefault("forNew", v)}
                  className={dd}
                  options={[{ value: "", label: emptyLabel(teamDef.forNew) }, ...list.map((x) => ({ value: String(x.id), label: x.name, note: x.team ? "Team" : undefined }))]}
                />
              </label>
              <label className={caption}>
                Default for replies and forwards
                <Dropdown
                  label={"Default for replies and forwards"}
                  value={String(def.forReply ?? "")}
                  disabled={!list.length}
                  onChange={(v) => setDefault("forReply", v)}
                  className={dd}
                  options={[{ value: "", label: emptyLabel(teamDef.forReply) }, ...list.map((x) => ({ value: String(x.id), label: x.name, note: x.team ? "Team" : undefined }))]}
                />
              </label>
              {box.shared && <p className="m-0 text-[13px] text-muted sm:col-span-2">This is what your own emails from this mailbox start with. Until you choose, the team default is used.</p>}
            </section>
            {box.shared && listSection("Team signatures", teamList, true)}
            {listSection(box.shared ? "Your own signatures for this mailbox" : "Your signatures", ownList, false)}
          </div>

      {editing && (
        <div className="fixed inset-0 z-[55] flex items-center justify-center bg-[rgba(46,36,28,.42)] p-5" onKeyDown={(e) => {
          if (e.key !== "Escape" || busy) return;
          // Close only the signature editor, not Settings around it.
          e.preventDefault();
          e.stopPropagation();
          setEditing(null);
        }}>
          <div role="dialog" aria-modal="true" aria-label={`${editing.id ? "Edit" : "Add"} ${editing.team ? "team signature" : "signature"}`} className="flex max-h-full w-[640px] max-w-full flex-col gap-3.5 overflow-y-auto rounded-2xl bg-white px-6 py-[22px] shadow-[0_24px_60px_rgba(46,36,28,.3)]">
            <div className="flex items-center">
              <h2 className="m-0 flex-1 font-head text-[19px] font-semibold">{`${editing.id ? "Edit" : "Add"} ${editing.team ? "team signature" : "signature"}`}</h2>
              <button onClick={() => setEditing(null)} disabled={busy} aria-label="Close" className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-soft hover:bg-bg">
                <Close size={18} />
              </button>
            </div>
            <label className={caption}>
              Signature name
              <input autoFocus maxLength={60} value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} placeholder="For example: Work, full" className={field} />
            </label>
            <label className={caption}>
              Signature
              <textarea
                rows={7}
                maxLength={4000}
                value={editing.body}
                onChange={(e) => setEditing({ ...editing, body: e.target.value })}
                placeholder={"Thank you,\n\nYour name\nYour company"}
                className="resize-y rounded-[10px] border border-line-strong px-3.5 py-3 text-[14.5px] font-normal leading-relaxed text-ink"
              />
              <span className="font-normal text-muted">Plain text. Once it is in an email you can format it there like the rest of the message.</span>
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={editing.defaultNew} onChange={(e) => setEditing({ ...editing, defaultNew: e.target.checked })} className="h-4 w-4 accent-[#E8693A]" />
              {editing.team ? "Team default for new messages" : "Set default for new messages"}
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={editing.defaultReply} onChange={(e) => setEditing({ ...editing, defaultReply: e.target.checked })} className="h-4 w-4 accent-[#E8693A]" />
              {editing.team ? "Team default for replies and forwards" : "Set default for replies and forwards"}
            </label>
            {formError && (
              <div role="alert" className="rounded-lg border border-orange-line bg-orange-soft px-3 py-2 text-[13px] text-orange-text">
                {formError}
              </div>
            )}
            <div className="mt-1 flex gap-2">
              <button onClick={save} disabled={busy} className="h-[38px] rounded-lg bg-orange px-5 text-sm font-semibold text-white hover:bg-orange-press disabled:opacity-60">
                {busy ? "Saving..." : "Save"}
              </button>
              <button onClick={() => setEditing(null)} disabled={busy} className="h-[38px] rounded-lg border border-line-strong bg-white px-4 text-sm">
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/** The same settings as a page of their own. */
export default function SignatureSettings({ email, build }: { email: string; build: string }) {
  return (
    <Shell active="mail" build={build}>
      <div className="scroll-thin flex min-h-0 flex-1 flex-wrap content-start overflow-y-auto">
        <nav aria-label="Settings" className="flex w-full flex-none flex-col gap-0.5 px-2.5 pb-2 pt-4 md:w-[240px]">
          <Link href="/mail" className="flex items-center gap-1.5 px-2 pb-3 pt-1 text-[13.5px] text-orange-text no-underline hover:underline">
            <Back size={15} /> Back to mail
          </Link>
          <b className="px-2 pb-2.5 font-head text-lg font-semibold">Settings</b>
          <span className="px-3.5 pb-1 pt-2 text-xs font-semibold text-muted">Account</span>
          <span aria-current="page" className="flex h-[38px] items-center rounded-lg bg-[#FBF3EE] px-3.5 text-sm font-semibold shadow-[inset_3px_0_0_#E8693A]">
            Signatures
          </span>
        </nav>
        <main className="min-w-0 flex-[999_1_560px] px-5 pb-8 pt-5 md:px-7">
          <div className="max-w-[820px]">
            <SignaturePanel email={email} showTitle />
          </div>
        </main>
      </div>
    </Shell>
  );
}
