"use client";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { api, fileSize, splitAddresses, type Attachment } from "@/lib/client";
import { applySignature, defaultSignature, isEmail, type SignatureData, type Suggestion } from "@/lib/compose";
import { askConfirm } from "./Dialogs";
import { Check, ChevronDown, Clip, Close, Send, Signature as SignatureIcon, Trash } from "./Icons";
import Recipients from "./Recipients";

export type Draft = {
  to?: string;
  cc?: string;
  bcc?: string;
  subject?: string;
  text?: string;
  inReplyTo?: string;
  references?: string[];
  replyToUid?: number;
  replyFolder?: string;
  draftUid?: number;
  forwardAttachments?: Attachment[];
  /** Send from this address (a shared mailbox the person may send as). */
  from?: string;
  /** Conversation key, so a shared mailbox can show who replied. */
  threadKey?: string;
};

export type FromOption = { address: string; label: string };

type FileItem = { filename: string; contentType: string; size: number; data: string };

const MAX = 20 * 1024 * 1024;
/** Above this, a draft is only saved when the person asks, so large files are not uploaded again and again. */
const AUTOSAVE_MAX = 5 * 1024 * 1024;
const AUTOSAVE_AFTER_MS = 8000;

function toBase64(buf: ArrayBuffer): string {
  let bin = "";
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

const clock = (d: Date) => d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

/**
 * An email being written, shown in the reading pane. Several can be open at once (one tab each);
 * the ones not in front stay mounted so nothing typed is lost.
 */
export default function Composer({
  initial,
  active,
  me,
  fromOptions = [],
  signatures,
  pool,
  onClose,
  onDone,
  onSubject,
  onSaved,
  register,
}: {
  initial: Draft;
  active: boolean;
  me: string;
  fromOptions?: FromOption[];
  signatures: SignatureData | null;
  pool: Suggestion[];
  /** Close the tab. saved tells the screen a draft now sits in Drafts. */
  onClose: (saved: boolean) => void;
  onDone: (mode: "send" | "discard") => void;
  onSubject: (subject: string) => void;
  /** A draft was saved; uid is its id in Drafts. */
  onSaved: (uid: number | undefined) => void;
  /** Hands the screen this email's "save and close", for the X on its tab. */
  register: (close: () => void) => void;
}) {
  const uid = useId();
  const kind: "new" | "reply" = initial.replyToUid || initial.forwardAttachments || /^(re|fwd?):/i.test(initial.subject ?? "") ? "reply" : "new";
  const [from, setFrom] = useState(initial.from || fromOptions[0]?.address || me);
  const [to, setTo] = useState<string[]>(() => splitAddresses(initial.to ?? ""));
  const [cc, setCc] = useState<string[]>(() => splitAddresses(initial.cc ?? ""));
  const [bcc, setBcc] = useState<string[]>(() => splitAddresses(initial.bcc ?? ""));
  const [showBcc, setShowBcc] = useState(!!initial.bcc);
  const [subject, setSubject] = useState(initial.subject ?? "");
  const [text, setText] = useState(initial.text ?? "");
  const [files, setFiles] = useState<FileItem[]>([]);
  const [busy, setBusy] = useState<"" | "send" | "draft" | "discard">("");
  const [error, setError] = useState("");
  const [menu, setMenu] = useState<"" | "send" | "sig">("");
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [autoOff, setAutoOff] = useState(false);
  /** The signature now in the body: undefined until the defaults have been applied, null for none. */
  const [sigId, setSigId] = useState<number | null | undefined>(initial.draftUid ? null : undefined);

  const body = useRef<HTMLTextAreaElement>(null);
  const toRef = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const pending = useRef({ to: "", cc: "", bcc: "" });
  const draftUid = useRef<number | undefined>(initial.draftUid);
  const inflight = useRef<Promise<unknown> | null>(null);
  const forwarded = useRef(0);
  const sigBody = useRef("");

  const snapshot = () => JSON.stringify([from, to, cc, bcc, subject, text, files.map((f) => f.filename + f.size)]);
  /** What the email looked like when it opened (after the signature went in) and at the last save. */
  const opened = useRef<string | null>(initial.draftUid ? snapshot() : null);
  const saved = useRef<string | null>(initial.draftUid ? snapshot() : null);
  const now = snapshot();
  const changed = opened.current !== null && now !== opened.current;
  const unsaved = changed && now !== saved.current;
  const total = files.reduce((s, f) => s + f.size, 0);

  const mySigs = (signatures?.signatures ?? []).filter((s) => s.mailbox === from.toLowerCase());

  // Put the default signature in once the signatures have loaded. A draft opened again keeps its text as it is.
  useEffect(() => {
    if (sigId !== undefined || !signatures) return;
    const def = defaultSignature(signatures, from, kind);
    sigBody.current = def?.body ?? "";
    setSigId(def?.id ?? null);
    if (def) setText((t) => applySignature(t, "", def.body));
  }, [signatures, sigId, from, kind]);
  // The opening state is taken after that, so a signature alone does not count as a change.
  useEffect(() => {
    if (opened.current === null && sigId !== undefined) opened.current = snapshot();
  });

  useEffect(() => {
    if (!active) return;
    if (to.length) {
      body.current?.focus();
      body.current?.setSelectionRange(0, 0);
    } else toRef.current?.focus();
    // Only when the tab comes to the front.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => onSubject(subject), [subject]);

  // Bring along the original attachments when forwarding.
  useEffect(() => {
    if (!initial.forwardAttachments?.length) return;
    (async () => {
      const got: FileItem[] = [];
      for (const a of initial.forwardAttachments!) {
        try {
          const r = await fetch(`${a.url}&download=1`);
          got.push({ filename: a.filename, contentType: a.contentType, size: a.size, data: toBase64(await r.arrayBuffer()) });
        } catch {
          /* skip one that cannot be fetched */
        }
      }
      forwarded.current = got.length;
      setFiles((f) => [...f, ...got]);
      // Files that came with the forward are part of how the email opened.
      opened.current = null;
    })();
  }, [initial.forwardAttachments]);

  async function addFiles(list: FileList | null) {
    if (!list) return;
    const next: FileItem[] = [];
    let sum = total;
    for (const f of Array.from(list)) {
      sum += f.size;
      if (sum > MAX) {
        setError("Attachments can be up to 20 MB in total.");
        break;
      }
      next.push({ filename: f.name, contentType: f.type || "application/octet-stream", size: f.size, data: toBase64(await f.arrayBuffer()) });
    }
    setFiles((cur) => [...cur, ...next]);
  }

  /** The address lists, with anything typed but not yet locked in. */
  function lists() {
    const plus = (list: string[], typed: string) => {
      const have = new Set(list.map((a) => a.toLowerCase()));
      return [...list, ...splitAddresses(typed).filter((a) => !have.has(a.toLowerCase()))];
    };
    return { to: plus(to, pending.current.to), cc: plus(cc, pending.current.cc), bcc: plus(bcc, pending.current.bcc) };
  }

  const post = useCallback(
    (mode: "send" | "draft" | "discard", l: { to: string[]; cc: string[]; bcc: string[] }) => {
      const own = !from || from.toLowerCase() === me.toLowerCase();
      return api<{ ok: boolean; draftUid?: number }>(own ? "/api/send" : `/api/send?mbox=${encodeURIComponent(from)}`, {
        method: "POST",
        body: JSON.stringify({
          mode,
          // A draft may hold an address that is still being typed; only complete ones are kept.
          to: mode === "send" ? l.to : l.to.filter(isEmail),
          cc: mode === "send" ? l.cc : l.cc.filter(isEmail),
          bcc: mode === "send" ? l.bcc : l.bcc.filter(isEmail),
          subject,
          text,
          inReplyTo: initial.inReplyTo,
          references: initial.references,
          replyToUid: initial.replyToUid,
          replyFolder: initial.replyFolder,
          draftUid: draftUid.current,
          threadKey: own ? undefined : initial.threadKey,
          attachments: mode === "discard" ? [] : files.map(({ filename, contentType, data }) => ({ filename, contentType, data })),
        }),
      });
    },
    [from, me, subject, text, files, initial.inReplyTo, initial.references, initial.replyToUid, initial.replyFolder, initial.threadKey],
  );

  /** Saves the draft to Drafts, replacing the copy saved before. */
  async function save(): Promise<boolean> {
    if (inflight.current) await inflight.current.catch(() => null);
    const snap = snapshot();
    const run = post("draft", lists());
    inflight.current = run;
    try {
      const r = await run;
      // Without the new id the next save could not replace this one, so saving by itself stops.
      if (r.draftUid) draftUid.current = r.draftUid;
      else setAutoOff(true);
      saved.current = snap;
      setSavedAt(new Date());
      onSaved(r.draftUid);
      return true;
    } catch (e) {
      setError(`The draft was not saved. ${(e as Error).message}`);
      return false;
    } finally {
      if (inflight.current === run) inflight.current = null;
    }
  }

  // Save by itself a few seconds after the last change.
  const saveRef = useRef(save);
  saveRef.current = save;
  useEffect(() => {
    if (!unsaved || busy || autoOff || total > AUTOSAVE_MAX) return;
    const id = window.setTimeout(() => saveRef.current(), AUTOSAVE_AFTER_MS);
    return () => window.clearTimeout(id);
  }, [now, unsaved, busy, autoOff, total]);

  async function send() {
    setError("");
    setMenu("");
    const l = lists();
    const all = [...l.to, ...l.cc, ...l.bcc];
    if (all.length === 0) return setError("Add at least one recipient.");
    if (all.some((a) => !isEmail(a))) return setError("One of the addresses is not complete. Check the ones marked in red.");
    if (!subject.trim() && !(await askConfirm({ title: "Send without a subject?", confirmLabel: "Send anyway" }))) return;
    setBusy("send");
    try {
      if (inflight.current) await inflight.current.catch(() => null);
      await post("send", l);
      onDone("send");
    } catch (e) {
      setError((e as Error).message);
      setBusy("");
    }
  }

  async function saveNow() {
    setError("");
    setMenu("");
    setBusy("draft");
    await save();
    setBusy("");
  }

  /** The X on the tab: keep what was written as a draft, then close. */
  async function close() {
    if (busy) return;
    if (unsaved) {
      setBusy("draft");
      const ok = await save();
      setBusy("");
      if (!ok) return;
    }
    onClose(draftUid.current !== undefined && changed);
  }

  async function discard() {
    if (busy) return;
    if ((changed || draftUid.current) && !(await askConfirm({ title: "Discard this email?", message: "What you wrote will be deleted, also from Drafts.", confirmLabel: "Discard", danger: true }))) return;
    setBusy("discard");
    try {
      if (inflight.current) await inflight.current.catch(() => null);
      if (draftUid.current) await post("discard", { to: [], cc: [], bcc: [] });
      onDone("discard");
    } catch (e) {
      setError((e as Error).message);
      setBusy("");
    }
  }
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => register(() => closeRef.current()));

  function pickSignature(id: number | null) {
    const next = id === null ? "" : (mySigs.find((s) => s.id === id)?.body ?? "");
    setText((t) => applySignature(t, sigBody.current, next));
    sigBody.current = next;
    setSigId(id);
    setMenu("");
    body.current?.focus();
  }

  function changeFrom(addr: string) {
    setFrom(addr);
    // The other mailbox has its own signatures: swap to its default.
    if (!signatures || initial.draftUid) return;
    const def = defaultSignature(signatures, addr, kind);
    setText((t) => applySignature(t, sigBody.current, def?.body ?? ""));
    sigBody.current = def?.body ?? "";
    setSigId(def?.id ?? null);
  }

  const status = busy === "draft" ? "Saving draft..." : savedAt ? `Draft saved at ${clock(savedAt)}` : total > AUTOSAVE_MAX && unsaved ? "Not saved yet (large attachments)" : "";
  const title = initial.replyToUid ? "Reply" : subject.startsWith("Fwd") ? "Forward" : "New email";
  const iconBtn = "flex h-9 w-9 items-center justify-center rounded-lg text-ink-soft hover:bg-bg hover:text-ink disabled:opacity-40";
  const menuItem = "flex h-9 w-full items-center gap-2 rounded-[7px] px-2.5 text-left text-sm text-ink hover:bg-paper";

  return (
    <section
      aria-label={title}
      className={`mx-2.5 min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-line bg-white ${active ? "flex" : "hidden"}`}
      onKeyDown={(e) => {
        if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) send();
        if (e.key === "Escape") setMenu("");
      }}
    >
      <div className="flex flex-none items-center gap-1.5 border-b border-line px-3.5 py-2.5">
        <div className="relative flex flex-none">
          <button disabled={!!busy} onClick={send} className="flex h-9 items-center gap-2 rounded-l-lg bg-orange px-3.5 text-sm font-semibold text-white hover:bg-orange-press disabled:opacity-60">
            <Send size={16} /> {busy === "send" ? "Sending..." : "Send"}
          </button>
          <button
            disabled={!!busy}
            aria-label="More send options"
            aria-haspopup="menu"
            aria-expanded={menu === "send"}
            onClick={() => setMenu(menu === "send" ? "" : "send")}
            className="flex h-9 w-8 items-center justify-center rounded-r-lg border-l border-white/45 bg-orange text-white hover:bg-orange-press disabled:opacity-60"
          >
            <ChevronDown size={14} />
          </button>
          {menu === "send" && (
            <div role="menu" className="absolute left-0 top-full z-30 mt-1 flex w-[200px] flex-col rounded-[10px] border border-line-strong bg-white p-1.5 shadow-[0_14px_36px_rgba(46,36,28,.2)]">
              <button role="menuitem" className={menuItem} onClick={send}>
                Send
              </button>
              <button role="menuitem" className={menuItem} onClick={saveNow}>
                Save draft
              </button>
            </div>
          )}
        </div>
        <input ref={fileInput} type="file" multiple className="hidden" onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
        <button onClick={() => fileInput.current?.click()} className="ml-1 flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-[13.5px] text-ink hover:bg-bg">
          <Clip size={17} /> Attach file
        </button>
        <div className="relative">
          <button aria-haspopup="menu" aria-expanded={menu === "sig"} onClick={() => setMenu(menu === "sig" ? "" : "sig")} className="flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-[13.5px] text-ink hover:bg-bg">
            <SignatureIcon size={17} /> Signature <ChevronDown size={12} />
          </button>
          {menu === "sig" && (
            <div role="menu" aria-label="Signatures" className="absolute left-0 top-full z-30 mt-1 flex w-[240px] flex-col rounded-[10px] border border-line-strong bg-white p-1.5 shadow-[0_14px_36px_rgba(46,36,28,.2)]">
              {mySigs.map((s) => (
                <button key={s.id} role="menuitemradio" aria-checked={sigId === s.id} className={menuItem} onClick={() => pickSignature(s.id)}>
                  <span className={`flex text-orange-text ${sigId === s.id ? "" : "invisible"}`}>
                    <Check size={16} />
                  </span>
                  <span className="truncate">{s.name}</span>
                </button>
              ))}
              {mySigs.length > 0 && (
                <button role="menuitemradio" aria-checked={!sigId} className={menuItem} onClick={() => pickSignature(null)}>
                  <span className={`flex text-orange-text ${!sigId ? "" : "invisible"}`}>
                    <Check size={16} />
                  </span>
                  No signature
                </button>
              )}
              {mySigs.length === 0 && <span className="px-2.5 py-2 text-[13px] text-muted">{signatures?.ready === false ? "Signatures are not available yet." : "You have no signatures for this address yet."}</span>}
              <span className="my-1 h-px bg-line" />
              <a role="menuitem" href="/settings/signatures" target="_blank" rel="noreferrer" className={`${menuItem} pl-[34px] no-underline`}>
                Signatures...
              </a>
            </div>
          )}
        </div>
        <span className="flex-1" />
        <span className="hidden text-xs text-muted xl:inline">Ctrl+Enter to send</span>
        <button disabled={!!busy} onClick={discard} aria-label="Discard this email" title="Discard" className={iconBtn}>
          <Trash size={18} />
        </button>
      </div>

      <div className="scroll-thin flex min-h-0 flex-1 flex-col overflow-y-auto">
        <div className="flex flex-none flex-col gap-2.5 px-4 pt-3">
          {fromOptions.length > 1 && (
            <div className="flex items-center gap-3">
              <label htmlFor={`${uid}from`} className="flex h-[34px] w-[60px] flex-none items-center justify-center rounded-[7px] border border-line-strong bg-white text-[13.5px] font-semibold text-ink">
                From
              </label>
              <select id={`${uid}from`} value={from} onChange={(e) => changeFrom(e.target.value)} className="h-[34px] min-w-0 flex-1 rounded-lg border border-line-strong bg-white px-2 text-sm">
                {fromOptions.map((o) => (
                  <option key={o.address} value={o.address}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
          )}
          <Recipients
            label="To"
            value={to}
            onChange={setTo}
            onPending={(t) => (pending.current.to = t)}
            pool={pool}
            me={me}
            inputRef={toRef}
            trailing={
              !showBcc && (
                <button type="button" onClick={() => setShowBcc(true)} className="flex-none px-1 text-[13.5px] font-medium text-orange-text hover:underline">
                  Bcc
                </button>
              )
            }
          />
          <Recipients label="Cc" value={cc} onChange={setCc} onPending={(t) => (pending.current.cc = t)} pool={pool} me={me} />
          {showBcc && <Recipients label="Bcc" value={bcc} onChange={setBcc} onPending={(t) => (pending.current.bcc = t)} pool={pool} me={me} />}
          <div className="flex items-center gap-3 border-b border-line pb-1.5">
            <label htmlFor={`${uid}subject`} className="sr-only">
              Subject
            </label>
            <input id={`${uid}subject`} value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Add a subject" className="h-9 min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-muted" />
            <span role="status" className="flex-none text-[12.5px] text-muted">
              {status}
            </span>
          </div>
        </div>
        <label htmlFor={`${uid}body`} className="sr-only">
          Message
        </label>
        <textarea
          id={`${uid}body`}
          ref={body}
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="min-h-[220px] flex-1 resize-none px-4 py-3 text-[14.5px] leading-relaxed text-ink outline-none focus-visible:outline-none"
          placeholder="Write your message"
        />
        {files.length > 0 && (
          <div className="flex flex-none flex-wrap gap-2 px-4 pb-3">
            {files.map((f, i) => (
              <span key={i} className="flex items-center gap-2 rounded-lg border border-line bg-paper py-1 pl-2.5 pr-1 text-[12.5px]">
                <span className="max-w-[180px] truncate font-medium">{f.filename}</span>
                <span className="text-muted">{fileSize(f.size)}</span>
                <button aria-label={`Remove ${f.filename}`} onClick={() => setFiles(files.filter((_, j) => j !== i))} className="rounded p-0.5 text-muted hover:bg-sand hover:text-ink">
                  <Close size={13} />
                </button>
              </span>
            ))}
          </div>
        )}
        {error && (
          <div role="alert" className="mx-4 mb-3 flex-none rounded-lg border border-orange-line bg-orange-soft px-3 py-2 text-[13px] text-orange-text">
            {error}
          </div>
        )}
      </div>
    </section>
  );
}
