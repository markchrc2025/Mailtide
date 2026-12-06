"use client";
import { usePrefs } from "@/lib/prefs";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { api, fileSize, splitAddresses, type Attachment, timeOfDay } from "@/lib/client";
import { EMAIL_FONTS, FONT_SIZES, QUOTE_ATTR, SAID_STYLE, SIG_ATTR, defaultSignature, fontNameOf, sizeLabelOf, escapeHtml, initialBodyHtml, isEmail, linesToHtml, type Importance, type SignatureData, type Suggestion } from "@/lib/compose";
import { printEmail } from "@/lib/print";
import { MAX_TOTAL, dragHasFiles, fitFiles, mb, parseAttachmentUrl, sendGate, statusLine, usedBytes, type AttachStatus } from "@/lib/attach";
import { askConfirm, askText } from "./Dialogs";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Bullets,
  Check as CheckIcon,
  ChevronDown,
  ClearFormat,
  Clip,
  Clock,
  Close,
  Upload as UploadIcon,
  Emoji,
  High,
  Indent,
  Italic,
  LinkIcon,
  Low,
  Numbers,
  Outdent,
  Picture,
  Print,
  Quote,
  Redo,
  Save,
  Send,
  Signature as SignatureIcon,
  Strike,
  Table,
  TextIcon,
  Trash,
  Underline,
  Undo,
} from "./Icons";
import Recipients from "./Recipients";
import RichText, { type RichHandle, type RichState } from "./RichText";
import { Btn, Check, Dropdown, Group, IconBtn, Menu, RibbonModeContext, RibbonRow, Rows, SmallBtn, menuItem, type RibbonMode } from "./Ribbon";

export type Draft = {
  to?: string;
  cc?: string;
  bcc?: string;
  subject?: string;
  text?: string;
  /** The formatted body of a saved draft that is opened again. */
  html?: string;
  inReplyTo?: string;
  references?: string[];
  replyToUid?: number;
  replyFolder?: string;
  draftUid?: number;
  forwardAttachments?: Attachment[];
  /** Attachments of a saved draft that is opened again (copied on the server, MTD-137). */
  attachments?: Attachment[];
  /** Send from this address (a shared mailbox the person may send as). */
  from?: string;
  /** Conversation key, so a shared mailbox can show who replied. */
  threadKey?: string;
  /** Kept from a saved draft that is opened again. */
  importance?: Importance;
  plain?: boolean;
};

export type FromOption = { address: string; label: string };
/** The ribbon tabs that belong to the email being written. */
export const COMPOSE_TABS = ["Message", "Insert", "Format text", "Options"] as const;

/**
 * One attachment (MTD-137). New files upload in pieces as soon as they are added; files of a forwarded
 * email or a reopened draft are copied on the server. Sending only names the uploads.
 */
type FileItem = {
  key: string;
  filename: string;
  contentType: string;
  size: number;
  status: AttachStatus;
  progress: number;
  uploadId?: string;
  error?: string;
  /** The picked file, kept for Retry. */
  file?: File;
  /** Came with the email when it opened (forward or saved draft). */
  initial?: boolean;
  copy?: { uid: number; index: number; folder: string; mbox: string };
};
type MenuKind = "send" | "sig" | "emoji" | "color" | "highlight";
type MenuState = { kind: MenuKind; rect: DOMRect } | null;

const CHUNK = 1024 * 1024;
let fileSeq = 0;
const nextKey = () => `f${Date.now().toString(36)}${(fileSeq++).toString(36)}`;
const AUTOSAVE_AFTER_MS = 8000;
const FONT_OPTIONS = EMAIL_FONTS.map((f) => ({ value: f.name, label: f.name, style: { fontFamily: f.stack } }));
const SIZE_OPTIONS = FONT_SIZES.map((z) => ({ value: z.label, label: z.label }));
const COLORS = ["#2A2420", "#B3261E", "#A3431D", "#2C6B3A", "#2F5B8A", "#6B3FA0"];
const HIGHLIGHTS = ["#FFF200", "#C8F7C5", "#CFE8FF", "#FFD6E7", "#FFE0B2"];
const EMOJI = "😀 😊 😂 🙂 😉 😍 🤔 😅 😢 😮 👍 👎 🙏 👏 💪 🙌 🎉 🔥 ⭐ ✅ ❌ ⚠️ 💡 📌 📎 📅 ⏰ ✉️ 📞 💬 ❤️ 👋".split(" ");


const clock = (d: Date) => timeOfDay(d);
/** The body as it is sent: a line formatted with Quote becomes a styled block, quoted history stays as it is. */
function outgoingHtml(root: HTMLElement): string {
  const copy = root.cloneNode(true) as HTMLElement;
  copy.querySelectorAll("blockquote").forEach((q) => {
    if (q.closest(`[${QUOTE_ATTR}]`)) return;
    const d = document.createElement("div");
    d.setAttribute("style", SAID_STYLE);
    d.innerHTML = q.innerHTML;
    q.replaceWith(d);
  });
  return copy.innerHTML;
}

/**
 * A plain text body line by line, one line per block, the same way linesToHtml builds it, so a plain
 * text draft opens again with the same empty lines (innerText adds extra ones between blocks).
 */
function plainText(root: HTMLElement): string {
  const lines: string[] = [];
  const walk = (el: Element) => {
    let inline = "";
    const flush = () => {
      if (inline) lines.push(inline);
      inline = "";
    };
    for (const n of Array.from(el.childNodes)) {
      if (n.nodeType === 3) inline += n.textContent ?? "";
      else if (n.nodeType === 1) {
        const e = n as Element;
        if (e.tagName === "BR") {
          if (inline) flush();
          else if (el.childNodes.length > 1) lines.push("");
        } else if (/^(DIV|P|LI|BLOCKQUOTE|UL|OL|PRE|H\d)$/.test(e.tagName)) {
          flush();
          if (e.innerHTML.toLowerCase() === "<br>" || !e.textContent) lines.push("");
          else walk(e);
        } else inline += e.textContent ?? "";
      }
    }
    flush();
  };
  walk(root);
  return lines.join("\n");
}

const NO_RECIPIENT = "Add at least one recipient.";
const BAD_ADDRESS = "One of the addresses is not complete. Check the ones marked in red.";
const BLANK = "<div><br></div>";
const isBlank = (n: Element | null) => !!n && n.tagName === "DIV" && n.innerHTML.toLowerCase() === "<br>";

/** Puts a signature into the body, swaps the one that is there, or (with an empty body) takes it out. */
function setSignatureIn(root: HTMLElement, body: string) {
  const have = root.querySelector<HTMLElement>(`[${SIG_ATTR}]`);
  if (!body.trim()) {
    if (!have) return;
    if (isBlank(have.previousElementSibling)) have.previousElementSibling!.remove();
    have.remove();
    return;
  }
  if (have) {
    have.innerHTML = linesToHtml(body.trim());
    return;
  }
  const sig = document.createElement("div");
  sig.setAttribute(SIG_ATTR, "1");
  sig.innerHTML = linesToHtml(body.trim());
  // Under what was written and above any quoted original.
  const quote = root.querySelector(`[${QUOTE_ATTR}]`);
  const before = quote && isBlank(quote.previousElementSibling) ? quote.previousElementSibling : quote;
  root.insertBefore(sig, before);
  // An email with nothing written yet keeps a line to type on and an empty line above the signature.
  const prev = sig.previousElementSibling;
  if (!prev) sig.insertAdjacentHTML("beforebegin", BLANK + BLANK);
  else if (!isBlank(prev) || !prev.previousElementSibling) sig.insertAdjacentHTML("beforebegin", BLANK);
}

/**
 * An email being written, shown in the reading pane. Several can be open at once (one tab each);
 * the ones not in front stay mounted so nothing typed is lost. While it is in front, its commands
 * (Message, Insert, Format text, Options) are drawn into the ribbon.
 */
export default function Composer({
  initial,
  active,
  me,
  fromOptions = [],
  signatures,
  pool,
  ribbonSlot,
  ribbonTab,
  ribbonMode,
  onClose,
  onDone,
  onSubject,
  onSaved,
  onOpenSignatures,
  register,
}: {
  initial: Draft;
  active: boolean;
  me: string;
  fromOptions?: FromOption[];
  signatures: SignatureData | null;
  pool: Suggestion[];
  /** Where in the ribbon this email's commands are drawn. */
  ribbonSlot: HTMLElement | null;
  ribbonTab: string;
  ribbonMode: RibbonMode;
  /** Close the tab. saved tells the screen a draft now sits in Drafts. */
  onClose: (saved: boolean) => void;
  onDone: (mode: "send" | "discard") => void;
  onSubject: (subject: string) => void;
  /** A draft was saved; uid is its id in Drafts. */
  onSaved: (uid: number | undefined) => void;
  /** Opens the signature settings over the mail screen. */
  onOpenSignatures: () => void;
  /** Hands the screen this email's "save and close", for the X on its tab. */
  register: (close: () => void) => void;
}) {
  const uid = useId();
  const kind: "new" | "reply" = initial.replyToUid || initial.forwardAttachments || /^(re|fwd?):/i.test(initial.subject ?? "") ? "reply" : "new";
  const [from, setFrom] = useState(initial.from || fromOptions[0]?.address || me);
  const [to, setTo] = useState<string[]>(() => splitAddresses(initial.to ?? ""));
  const [cc, setCc] = useState<string[]>(() => splitAddresses(initial.cc ?? ""));
  const [bcc, setBcc] = useState<string[]>(() => splitAddresses(initial.bcc ?? ""));
  const [showCc, setShowCc] = useState(true);
  const [prefs] = usePrefs();
  // Settings, Mail, Compose: "Always show Bcc".
  const [showBcc, setShowBcc] = useState(!!initial.bcc || prefs.alwaysBcc);
  // Undo send: seconds left before the email goes, and a way to stop it.
  const [countdown, setCountdown] = useState(0);
  // Templates from the Templates folder (Settings, Mail, Templates).
  const [templates, setTemplates] = useState<{ uid: number; subject: string }[] | null>(null);
  useEffect(() => {
    api<{ templates: { uid: number; subject: string }[] }>("/api/account/templates").then((r) => setTemplates(r.templates), () => setTemplates([]));
  }, []);
  const undoRef = useRef<(() => void) | null>(null);
  const [showFrom, setShowFrom] = useState(true);
  const [subject, setSubject] = useState(initial.subject ?? "");
  const [firstHtml] = useState(() => initial.html || initialBodyHtml(initial.text ?? "", ""));
  const [html, setHtml] = useState(firstHtml);
  const [files, setFiles] = useState<FileItem[]>(() =>
    (initial.attachments ?? initial.forwardAttachments ?? []).flatMap((a) => {
      const c = parseAttachmentUrl(a.url);
      return c ? [{ key: nextKey(), filename: a.filename, contentType: a.contentType, size: a.size, status: "uploading" as const, progress: 0, initial: true, copy: c }] : [];
    }),
  );
  const filesRef = useRef(files);
  filesRef.current = files;
  const aborts = useRef(new Map<string, AbortController>());
  const [dragging, setDragging] = useState(false);
  const dragDepth = useRef(0);
  const [waitSend, setWaitSend] = useState(false);
  const [importance, setImportance] = useState<Importance>(initial.importance ?? "normal");
  const [plain, setPlain] = useState(!!initial.plain);
  const [busy, setBusy] = useState<"" | "send" | "draft" | "discard">("");
  const [error, setError] = useState("");
  const [menu, setMenu] = useState<MenuState>(null);
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [autoOff, setAutoOff] = useState(false);
  const [at, setAt] = useState<RichState>({ font: "", size: "", bold: false, italic: false, underline: false, strike: false });
  const fontNow = fontNameOf(at.font);
  const sizeNow = sizeLabelOf(at.size);
  /** The signature now in the body: undefined until the defaults have been applied, null for none. */
  const [sigId, setSigId] = useState<number | null | undefined>(initial.draftUid ? null : undefined);

  const rich = useRef<RichHandle>(null);
  const toRef = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const pending = useRef({ to: "", cc: "", bcc: "" });
  const draftUid = useRef<number | undefined>(initial.draftUid);
  const inflight = useRef<Promise<unknown> | null>(null);

  const snapshot = () => JSON.stringify([from, to, cc, bcc, subject, html, importance, plain, files.map((f) => (f.initial ? `i:${f.filename}${f.size}` : `${f.key}:${f.status === "done" ? f.uploadId : ""}`))]);
  /** What the email looked like when it opened (after the signature went in) and at the last save. */
  const opened = useRef<string | null>(initial.draftUid ? snapshot() : null);
  const saved = useRef<string | null>(initial.draftUid ? snapshot() : null);
  const now = snapshot();
  const changed = opened.current !== null && now !== opened.current;
  const unsaved = changed && now !== saved.current;
  const total = usedBytes(files);
  const gate = sendGate(files);

  const mySigs = (signatures?.signatures ?? []).filter((s) => s.mailbox === from.toLowerCase());

  function putSignature(body: string) {
    const root = rich.current?.root();
    if (!root) return;
    setSignatureIn(root, body);
    rich.current?.changed();
  }

  // Put the default signature in once the signatures have loaded. A draft opened again keeps its text as it is.
  useEffect(() => {
    if (sigId !== undefined || !signatures) return;
    const def = defaultSignature(signatures, from, kind);
    setSigId(def?.id ?? null);
    if (def) putSignature(def.body);
    // putSignature works on the page itself; nothing it reads changes between renders.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signatures, sigId, from, kind]);
  // The opening state is taken after that, so a signature alone does not count as a change.
  useEffect(() => {
    if (opened.current === null && sigId !== undefined) opened.current = snapshot();
  });

  useEffect(() => {
    if (!active) return;
    if (to.length) rich.current?.focus(true);
    else toRef.current?.focus();
    // Only when the tab comes to the front.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  useEffect(() => {
    onSubject(subject);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subject]);

  const patch = (key: string, change: Partial<FileItem>) => setFiles((cur) => cur.map((f) => (f.key === key ? { ...f, ...change } : f)));

  // Attachments of a forwarded email or a reopened draft: copied into uploads on the server.
  useEffect(() => {
    for (const f of filesRef.current) {
      if (!f.copy || f.uploadId) continue;
      const c = f.copy;
      api<{ id: string }>(c.mbox ? `/api/uploads?mbox=${encodeURIComponent(c.mbox)}` : "/api/uploads", { method: "POST", body: JSON.stringify({ copy: { uid: c.uid, folder: c.folder, index: c.index } }) }).then(
        (r) => patch(f.key, { uploadId: r.id, status: "done", progress: 1 }),
        (e) => patch(f.key, { status: "failed", error: `Could not bring this file along. ${(e as Error).message}` }),
      );
    }
    // Runs once, for the files the email opened with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Uploads one picked file in 1 MB pieces; each piece is retried a few times before giving up. */
  async function upload(key: string, file: File) {
    const ctl = new AbortController();
    aborts.current.set(key, ctl);
    try {
      const start = await api<{ id: string }>("/api/uploads", { method: "POST", body: JSON.stringify({ filename: file.name, contentType: file.type, size: file.size }), signal: ctl.signal });
      patch(key, { uploadId: start.id });
      let offset = 0;
      while (offset < file.size) {
        const piece = file.slice(offset, offset + CHUNK);
        let tries = 0;
        for (;;) {
          try {
            const res = await fetch(`/api/uploads?id=${start.id}&offset=${offset}`, { method: "PUT", headers: { "Content-Type": "application/octet-stream" }, body: piece, signal: ctl.signal, cache: "no-store" });
            const data = (await res.json().catch(() => ({}))) as { received?: number; error?: string };
            if (!res.ok) throw new Error(data.error || "Upload failed.");
            offset = data.received ?? offset + piece.size;
            break;
          } catch (e) {
            if (ctl.signal.aborted || ++tries >= 4) throw e;
            await new Promise((r) => setTimeout(r, 1000 * tries));
          }
        }
        patch(key, { progress: file.size ? offset / file.size : 1 });
      }
      patch(key, { status: "done", progress: 1 });
    } catch (e) {
      if (!ctl.signal.aborted) patch(key, { status: "failed", error: /expired|order|larger/i.test((e as Error).message) ? (e as Error).message : undefined });
    } finally {
      aborts.current.delete(key);
    }
  }

  function removeFile(key: string) {
    const f = filesRef.current.find((x) => x.key === key);
    aborts.current.get(key)?.abort();
    setFiles((cur) => cur.filter((x) => x.key !== key));
    if (f?.uploadId && !f.initial) api(`/api/uploads?id=${f.uploadId}`, { method: "DELETE" }).catch(() => undefined);
  }

  function retryFile(key: string) {
    const f = filesRef.current.find((x) => x.key === key);
    if (!f?.file) return;
    patch(key, { status: "uploading", progress: 0, error: undefined, uploadId: undefined });
    upload(key, f.file);
  }

  /** Adds picked, dropped or pasted files: those that fit the 25 MB start uploading at once. */
  function addFiles(list: FileList | File[] | null) {
    const picked = Array.from(list ?? []);
    if (!picked.length) return;
    const { take, message } = fitFiles(picked, usedBytes(filesRef.current), MAX_TOTAL);
    setError(message);
    const items: FileItem[] = take.map((file) => ({ key: nextKey(), filename: file.name, contentType: file.type || "application/octet-stream", size: file.size, status: "uploading", progress: 0, file }));
    setFiles((cur) => [...cur, ...items]);
    for (const it of items) upload(it.key, it.file!);
  }

  /** The address lists, with anything typed but not yet locked in. A hidden line is not sent to. */
  function lists() {
    const plus = (list: string[], typed: string) => {
      const have = new Set(list.map((a) => a.toLowerCase()));
      return [...list, ...splitAddresses(typed).filter((a) => !have.has(a.toLowerCase()))];
    };
    return { to: plus(to, pending.current.to), cc: showCc ? plus(cc, pending.current.cc) : [], bcc: showBcc ? plus(bcc, pending.current.bcc) : [] };
  }

  const post = useCallback(
    (mode: "send" | "draft" | "discard", l: { to: string[]; cc: string[]; bcc: string[] }) => {
      const own = !from || from.toLowerCase() === me.toLowerCase();
      const root = rich.current?.root();
      return api<{ ok: boolean; draftUid?: number }>(own ? "/api/send" : `/api/send?mbox=${encodeURIComponent(from)}`, {
        method: "POST",
        body: JSON.stringify({
          mode,
          // A draft may hold an address that is still being typed; only complete ones are kept.
          to: mode === "send" ? l.to : l.to.filter(isEmail),
          cc: mode === "send" ? l.cc : l.cc.filter(isEmail),
          bcc: mode === "send" ? l.bcc : l.bcc.filter(isEmail),
          subject,
          text: root ? (plain ? plainText(root) : root.innerText) : "",
          html: plain || mode === "discard" ? undefined : root ? outgoingHtml(root) : html,
          importance,
          inReplyTo: initial.inReplyTo,
          references: initial.references,
          replyToUid: initial.replyToUid,
          replyFolder: initial.replyFolder,
          draftUid: draftUid.current,
          threadKey: own ? undefined : initial.threadKey,
          attachments: mode === "discard" ? [] : files.filter((f) => f.status === "done" && f.uploadId).map((f) => ({ filename: f.filename, contentType: f.contentType, uploadId: f.uploadId })),
        }),
      });
    },
    [from, me, subject, html, plain, importance, files, initial.inReplyTo, initial.references, initial.replyToUid, initial.replyFolder, initial.threadKey],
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
    if (!unsaved || busy || autoOff || gate === "wait") return;
    const id = window.setTimeout(() => saveRef.current(), AUTOSAVE_AFTER_MS);
    return () => window.clearTimeout(id);
  }, [now, unsaved, busy, autoOff, gate]);

  // A message about the address lines goes away once those lines change.
  useEffect(() => {
    setError((e) => (e === NO_RECIPIENT || e === BAD_ADDRESS ? "" : e));
  }, [to, cc, bcc]);

  // Send pressed while files were still uploading: send once they are all up, stop if one fails.
  // The address lists from the moment Send was pressed; the newest finishSend runs with them, so it
  // sends the uploads as they are now, not as they were when Send was pressed.
  const pendingL = useRef<{ to: string[]; cc: string[]; bcc: string[] } | null>(null);
  const finishRef = useRef<(l: { to: string[]; cc: string[]; bcc: string[] }) => Promise<void>>(async () => undefined);
  useEffect(() => {
    if (!waitSend) return;
    if (gate === "failed") {
      setWaitSend(false);
      setError("A file did not upload. Retry it or remove it, then send again.");
    } else if (gate === "ready") {
      setWaitSend(false);
      if (pendingL.current) finishRef.current(pendingL.current);
    }
  }, [waitSend, gate]);

  async function send() {
    setError("");
    setMenu(null);
    if (gate === "failed") return setError("A file did not upload. Retry it or remove it, then send again.");
    const l = lists();
    const all = [...l.to, ...l.cc, ...l.bcc];
    if (all.length === 0) return setError(NO_RECIPIENT);
    if (all.some((a) => !isEmail(a))) return setError(BAD_ADDRESS);
    if (!subject.trim() && !(await askConfirm({ title: "Send without a subject?", confirmLabel: "Send anyway" }))) return;
    if (gate === "wait") {
      // Checks above are done; the rest runs when the last file is up.
      pendingL.current = l;
      setWaitSend(true);
      return;
    }
    await finishSend(l);
  }

  finishRef.current = (l) => finishSend(l);
  async function finishSend(l: { to: string[]; cc: string[]; bcc: string[] }) {
    // Settings, Mail, Compose: warn when the text mentions an attachment but none is added.
    const text = rich.current?.root()?.innerText ?? "";
    if (prefs.warnAttach && files.length === 0 && /\b(attach(ed|ment|ments|ing)?|enclosed|nakalakip|naka-attach)\b/i.test(`${subject}\n${text.split(/\n-{2,}|\nOn .+wrote:/)[0]}`)) {
      if (!(await askConfirm({ title: "Send without an attachment?", message: "Your email mentions an attachment, but nothing is attached.", confirmLabel: "Send anyway" }))) return;
    }
    setBusy("send");
    // Settings, Mail, Compose: Undo send holds the email for the chosen seconds.
    if (prefs.undoSend > 0) {
      const go = await new Promise<boolean>((resolve) => {
        let left = prefs.undoSend;
        setCountdown(left);
        const id = window.setInterval(() => {
          left -= 1;
          setCountdown(left);
          if (left <= 0) {
            window.clearInterval(id);
            undoRef.current = null;
            resolve(true);
          }
        }, 1000);
        undoRef.current = () => {
          window.clearInterval(id);
          undoRef.current = null;
          setCountdown(0);
          resolve(false);
        };
      });
      if (!go) {
        setBusy("");
        return;
      }
    }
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
    setMenu(null);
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
  // An effect must return nothing (or a clean-up), so the calls are wrapped in braces.
  useEffect(() => {
    register(() => closeRef.current());
  });

  async function insertTemplate(v: string) {
    if (v === "__manage__") {
      setError("Open Settings, Mail, Templates in the mail window to add or delete templates.");
      return;
    }
    try {
      const t = await api<{ subject: string; text: string }>(`/api/account/templates?uid=${encodeURIComponent(v)}`);
      if (!subject.trim() && t.subject) setSubject(t.subject);
      rich.current?.insertText(t.text);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  function pickSignature(id: number | null) {
    putSignature(id === null ? "" : (mySigs.find((s) => s.id === id)?.body ?? ""));
    setSigId(id);
    setMenu(null);
  }

  function changeFrom(addr: string) {
    setFrom(addr);
    // The other mailbox has its own signatures: swap to its default.
    if (!signatures || initial.draftUid) return;
    const def = defaultSignature(signatures, addr, kind);
    putSignature(def?.body ?? "");
    setSigId(def?.id ?? null);
  }

  // ---- ribbon commands
  const fmt = (command: string, value?: string) => rich.current?.exec(command, value);
  const openMenu = (k: MenuKind) => (e: React.MouseEvent) => {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setMenu((m) => (m?.kind === k ? null : { kind: k, rect }));
  };

  async function addLink() {
    const hadSelection = !document.getSelection()?.isCollapsed;
    const typed = await askText({ title: "Add a link", message: "The selected text becomes the link. With nothing selected, the address itself is added.", placeholder: "https://", confirmLabel: "Add link" });
    if (!typed?.trim()) return;
    const url = /^(https?:|mailto:)/i.test(typed.trim()) ? typed.trim() : `https://${typed.trim()}`;
    if (hadSelection) fmt("createLink", url);
    else fmt("insertHTML", `<a href="${escapeHtml(url)}">${escapeHtml(url)}</a>&nbsp;`);
  }

  async function togglePlain() {
    const root = rich.current?.root();
    if (!root) return;
    if (!plain) {
      if (!(await askConfirm({ title: "Switch to plain text?", message: "Bold, colours, lists and other formatting in this email will be removed.", confirmLabel: "Switch" }))) return;
      root.innerHTML = linesToHtml(root.innerText.replace(/\n{3,}/g, "\n\n"));
      // The signature becomes ordinary text, so the menu no longer swaps it.
      setSigId(null);
      rich.current?.changed();
    }
    setPlain(!plain);
  }

  function printDraft() {
    const l = lists();
    const ok = printEmail(subject, [["From", from], ["To", l.to.join(", ")], ["Cc", l.cc.join(", ")], ["Bcc", l.bcc.join(", ")]], rich.current?.root()?.innerHTML ?? "");
    if (!ok) setError("The print window was blocked. Allow pop-ups for MailTide and try again.");
  }

  const sm = 16;
  const sel = "h-[26px] flex-none rounded-md border border-line-strong bg-white px-1.5 text-[13px] text-ink hover:bg-paper";
  const colorBtn = "flex h-[30px] w-[30px] flex-none flex-col items-center justify-center gap-0.5 rounded-[7px] text-[13px] font-semibold text-ink-soft hover:bg-bg disabled:opacity-40";
  const basicText = (
    <Group label="Basic text">
      <Rows>
        <>
          <Dropdown
            keepFocus
            disabled={plain}
            label="Font"
            value={fontNow}
            placeholder={fontNow}
            options={FONT_OPTIONS.some((o) => o.value === fontNow) ? FONT_OPTIONS : [{ value: fontNow, label: fontNow, style: { fontFamily: fontNow } }, ...FONT_OPTIONS]}
            onChange={(name) => fmt("fontName", EMAIL_FONTS.find((f) => f.name === name)?.stack ?? name)}
            menuWidth={240}
            className={`${sel} w-[150px]`}
          />
          <Dropdown
            keepFocus
            disabled={plain}
            label="Font size"
            value={sizeNow}
            placeholder={sizeNow}
            options={SIZE_OPTIONS}
            onChange={(label) => {
              const step = FONT_SIZES.find((z) => z.label === label)?.step;
              if (step) fmt("fontSize", step);
            }}
            menuWidth={110}
            className={`${sel} w-[62px]`}
          />
          <IconBtn disabled={plain} icon={<ClearFormat size={sm} />} label="Clear formatting" onClick={() => fmt("removeFormat")} />
        </>
        <>
          <IconBtn disabled={plain} icon={<Bold size={sm} />} label="Bold" pressed={at.bold} onClick={() => fmt("bold")} />
          <IconBtn disabled={plain} icon={<Italic size={sm} />} label="Italic" pressed={at.italic} onClick={() => fmt("italic")} />
          <IconBtn disabled={plain} icon={<Underline size={sm} />} label="Underline" pressed={at.underline} onClick={() => fmt("underline")} />
          <IconBtn disabled={plain} icon={<Strike size={sm} />} label="Strikethrough" pressed={at.strike} onClick={() => fmt("strikeThrough")} />
          <button disabled={plain} aria-label="Highlight colour" title="Highlight colour" aria-haspopup="menu" onMouseDown={(e) => e.preventDefault()} onClick={openMenu("highlight")} className={colorBtn}>
            <span className="leading-none">ab</span>
            <span className="h-[3px] w-4 rounded-sm bg-[#FFF200]" />
          </button>
          <button disabled={plain} aria-label="Font colour" title="Font colour" aria-haspopup="menu" onMouseDown={(e) => e.preventDefault()} onClick={openMenu("color")} className={colorBtn}>
            <span className="leading-none">A</span>
            <span className="h-[3px] w-4 rounded-sm bg-[#B3261E]" />
          </button>
        </>
      </Rows>
    </Group>
  );
  const paragraph = (
    <Group label="Paragraph">
      <Rows>
        <>
          <IconBtn disabled={plain} icon={<Bullets size={sm} />} label="Bullets" onClick={() => fmt("insertUnorderedList")} />
          <IconBtn disabled={plain} icon={<Numbers size={sm} />} label="Numbering" onClick={() => fmt("insertOrderedList")} />
          <IconBtn disabled={plain} icon={<Outdent size={sm} />} label="Decrease indent" onClick={() => fmt("outdent")} />
          <IconBtn disabled={plain} icon={<Indent size={sm} />} label="Increase indent" onClick={() => fmt("indent")} />
        </>
        <>
          <IconBtn disabled={plain} icon={<Quote size={sm} />} label="Quote" onClick={() => fmt("formatBlock", "blockquote")} />
          <IconBtn disabled={plain} icon={<AlignLeft size={sm} />} label="Align left" onClick={() => fmt("justifyLeft")} />
          <IconBtn disabled={plain} icon={<AlignCenter size={sm} />} label="Centre" onClick={() => fmt("justifyCenter")} />
          <IconBtn disabled={plain} icon={<AlignRight size={sm} />} label="Align right" onClick={() => fmt("justifyRight")} />
        </>
      </Rows>
    </Group>
  );
  const history = (
    <Group label="Undo">
      <Rows>
        <IconBtn icon={<Undo size={sm} />} label="Undo" onClick={() => fmt("undo")} />
        <IconBtn icon={<Redo size={sm} />} label="Redo" onClick={() => fmt("redo")} />
      </Rows>
    </Group>
  );
  const tags = (
    <Group label="Tags">
      <Rows>
        <SmallBtn icon={<High size={15} className="text-[#B3261E]" />} label="High importance" pressed={importance === "high"} onClick={() => setImportance(importance === "high" ? "normal" : "high")} />
        <SmallBtn icon={<Low size={15} className="text-[#2F5B8A]" />} label="Low importance" pressed={importance === "low"} onClick={() => setImportance(importance === "low" ? "normal" : "low")} />
      </Rows>
    </Group>
  );
  const ribbon =
    ribbonTab === "Message" ? (
      <RibbonRow>
        {history}
        {basicText}
        {paragraph}
        <Group label="Insert">
          <Rows>
            <>
              <SmallBtn icon={<Clip size={15} />} label="Attach file" onClick={() => fileInput.current?.click()} />
              <SmallBtn disabled={plain} keepFocus icon={<LinkIcon size={15} />} label="Link" onClick={addLink} />
            </>
            <>
              <SmallBtn keepFocus icon={<SignatureIcon size={15} />} label="Signature" caret onClick={openMenu("sig")} />
              <SmallBtn keepFocus icon={<Emoji size={15} />} label="Emoji" caret onClick={openMenu("emoji")} />
            </>
            <>
              <SmallBtn soon icon={<Picture size={15} />} label="Pictures" />
              <SmallBtn soon icon={<Table size={15} />} label="Table" caret />
            </>
          </Rows>
        </Group>
        {tags}
      </RibbonRow>
    ) : ribbonTab === "Insert" ? (
      <RibbonRow>
        <Group label="Include">
          <Btn icon={<Clip size={17} />} label="Attach file" onClick={() => fileInput.current?.click()} />
          <Btn disabled={plain} keepFocus icon={<LinkIcon size={17} />} label="Link" onClick={addLink} />
          <Btn keepFocus icon={<SignatureIcon size={17} />} label="Signature" caret onClick={openMenu("sig")} />
          <Btn keepFocus icon={<Emoji size={17} />} label="Emoji" caret onClick={openMenu("emoji")} />
          <Btn soon icon={<Picture size={17} />} label="Pictures" />
          <Btn soon icon={<Table size={17} />} label="Table" caret />
        </Group>
      </RibbonRow>
    ) : ribbonTab === "Format text" ? (
      <RibbonRow>
        {history}
        {basicText}
        {paragraph}
      </RibbonRow>
    ) : ribbonTab === "Options" ? (
      <RibbonRow>
        <Group label="Send">
          <Btn soon icon={<Clock size={17} />} label="Schedule send" />
        </Group>
        <Group label="Show fields">
          <Rows>
            <Check label="Show Bcc" checked={showBcc} onChange={setShowBcc} />
            <Check label="Show Cc" checked={showCc} onChange={setShowCc} />
            {fromOptions.length > 1 && <Check label="Show From" checked={showFrom} onChange={setShowFrom} />}
          </Rows>
        </Group>
        <Group label="Tracking">
          <Rows>
            <Check soon label="Request delivery receipt" checked={false} onChange={() => {}} />
            <Check soon label="Request read receipt" checked={false} onChange={() => {}} />
          </Rows>
        </Group>
        {tags}
        <Group label="Print">
          <Btn icon={<Print size={17} />} label="Print draft" onClick={printDraft} />
        </Group>
        <Group label="Format">
          <Btn icon={<TextIcon size={17} />} label={plain ? "Switch to formatted text" : "Switch to plain text"} pressed={plain} onClick={togglePlain} />
        </Group>
        <Group label="Save">
          <Btn icon={<Save size={17} />} label={busy === "draft" ? "Saving..." : "Save draft"} disabled={!!busy} onClick={saveNow} />
          <span className="flex flex-none items-center gap-1.5 self-center text-ink-soft">
            <TextIcon size={17} />
            <Dropdown
              id="mt-template"
              label="Insert template"
              value={null}
              placeholder={templates === null ? "Templates..." : "Insert template"}
              options={[...(templates ?? []).map((t) => ({ value: String(t.uid), label: t.subject })), { value: "__manage__", label: "Manage templates in Settings" }]}
              onChange={insertTemplate}
              className="h-[30px] w-[150px] rounded-lg border border-line-strong bg-white px-2 text-[13.5px] text-ink hover:bg-paper"
            />
          </span>
        </Group>
      </RibbonRow>
    ) : null;

  const status = busy === "draft" ? "Saving draft..." : savedAt ? `Draft saved at ${clock(savedAt)}` : "";
  const title = initial.replyToUid ? "Reply" : subject.startsWith("Fwd") ? "Forward" : "New email";
  const iconBtn = "flex h-9 w-9 items-center justify-center rounded-lg text-ink-soft hover:bg-bg hover:text-ink disabled:opacity-40";
  const tick = (on: boolean) => (
    <span className={`flex text-orange-text ${on ? "" : "invisible"}`}>
      <CheckIcon size={16} />
    </span>
  );

  return (
    <section
      aria-label={title}
      className={`relative mx-2.5 min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-line bg-white ${active ? "flex" : "hidden"}`}
      // Drag and drop files anywhere on the email being written (MTD-137).
      onDragEnterCapture={(e) => {
        if (!dragHasFiles(e.dataTransfer?.types)) return;
        e.preventDefault();
        dragDepth.current += 1;
        setDragging(true);
      }}
      onDragOverCapture={(e) => {
        if (!dragHasFiles(e.dataTransfer?.types)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
      }}
      onDragLeaveCapture={(e) => {
        if (!dragHasFiles(e.dataTransfer?.types)) return;
        dragDepth.current = Math.max(0, dragDepth.current - 1);
        if (dragDepth.current === 0) setDragging(false);
      }}
      onDropCapture={(e) => {
        if (!dragHasFiles(e.dataTransfer?.types)) return;
        // Stop the text area from opening or pasting the file itself.
        e.preventDefault();
        e.stopPropagation();
        dragDepth.current = 0;
        setDragging(false);
        addFiles(e.dataTransfer.files);
      }}
      // A copied file or screenshot pasted into the email becomes an attachment.
      onPasteCapture={(e) => {
        const pasted = Array.from(e.clipboardData?.files ?? []);
        if (!pasted.length) return;
        e.preventDefault();
        e.stopPropagation();
        addFiles(pasted.map((f, i) => (f.name && f.name !== "image.png" ? f : new File([f], `Pasted image ${new Date().toLocaleString("en-PH").replace(/[/,:]/g, "-")}${pasted.length > 1 ? ` ${i + 1}` : ""}.${(f.type.split("/")[1] || "png").replace("jpeg", "jpg")}`, { type: f.type }))));
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) send();
        if (e.key === "Escape") setMenu(null);
      }}
    >
      {active && ribbonSlot && ribbon && createPortal(<RibbonModeContext.Provider value={ribbonMode}>{ribbon}</RibbonModeContext.Provider>, ribbonSlot)}
      <input ref={fileInput} type="file" multiple className="hidden" onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
      {dragging && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-2 z-30 flex flex-col items-center justify-center gap-2 rounded-[10px] border-2 border-dashed border-orange bg-[rgba(251,237,230,.92)] text-center text-orange-text">
          <UploadIcon size={34} />
          <b className="text-[17px]">Drop files to attach</b>
          <span className="text-[13px] text-muted">Up to 25 MB in total</span>
        </div>
      )}

      {active && menu?.kind === "send" && (
        <Menu anchor={menu.rect} onClose={() => setMenu(null)} label="Send options" width={200}>
          <button role="menuitem" className={menuItem} onClick={send}>
            Send
          </button>
          <button role="menuitem" className={menuItem} onClick={saveNow}>
            Save draft
          </button>
        </Menu>
      )}
      {active && menu?.kind === "sig" && (
        <Menu anchor={menu.rect} onClose={() => setMenu(null)} label="Signatures" width={260}>
          {mySigs.map((s) => (
            <button key={s.id} role="menuitemradio" aria-checked={sigId === s.id} className={menuItem} onClick={() => pickSignature(s.id)}>
              {tick(sigId === s.id)}
              <span className="flex-1 truncate">{s.name}</span>
              {s.team && <span className="flex-none rounded-[5px] bg-[#DDE7F3] px-1.5 text-[11px] font-semibold text-[#2F5B8A]">Team</span>}
            </button>
          ))}
          {mySigs.length > 0 && (
            <button role="menuitemradio" aria-checked={!sigId} className={menuItem} onClick={() => pickSignature(null)}>
              {tick(!sigId)}
              No signature
            </button>
          )}
          {mySigs.length === 0 && <span className="px-2.5 py-2 text-[13px] text-muted">{signatures?.ready === false ? "Signatures are not available yet." : "No signatures for this address yet."}</span>}
          <span className="my-1 h-px flex-none bg-line" />
          <button
            role="menuitem"
            className={`${menuItem} pl-[34px]`}
            onClick={() => {
              setMenu(null);
              onOpenSignatures();
            }}
          >
            Signatures...
          </button>
        </Menu>
      )}
      {active && menu?.kind === "emoji" && (
        <Menu anchor={menu.rect} onClose={() => setMenu(null)} label="Emoji" width={292}>
          <div className="grid grid-cols-8 gap-0.5">
            {EMOJI.map((e) => (
              <button key={e} role="menuitem" aria-label={`Insert ${e}`} onClick={() => rich.current?.insertText(e)} className="flex h-[34px] w-[34px] items-center justify-center rounded-md text-xl hover:bg-paper">
                {e}
              </button>
            ))}
          </div>
        </Menu>
      )}
      {active && (menu?.kind === "color" || menu?.kind === "highlight") && (
        <Menu anchor={menu.rect} onClose={() => setMenu(null)} label={menu.kind === "color" ? "Font colour" : "Highlight colour"} width={230}>
          <div className="flex flex-wrap gap-1.5 p-1">
            {(menu.kind === "color" ? COLORS : HIGHLIGHTS).map((c) => (
              <button
                key={c}
                role="menuitem"
                aria-label={`Colour ${c}`}
                title={c}
                style={{ background: c }}
                className="h-7 w-7 flex-none rounded-md border border-line-strong"
                onClick={() => {
                  fmt(menu.kind === "color" ? "foreColor" : "hiliteColor", c);
                  setMenu(null);
                }}
              />
            ))}
            {menu.kind === "highlight" && (
              <button
                role="menuitem"
                className="h-7 flex-none rounded-md border border-line-strong px-2 text-[12.5px]"
                onClick={() => {
                  fmt("hiliteColor", "transparent");
                  setMenu(null);
                }}
              >
                None
              </button>
            )}
          </div>
        </Menu>
      )}

      <div className="flex flex-none items-center gap-1.5 border-b border-line px-3.5 py-2.5">
        <div className="flex flex-none">
          <button disabled={!!busy || waitSend} onClick={send} className="flex h-9 items-center gap-2 rounded-l-lg bg-orange px-3.5 text-sm font-semibold text-white hover:bg-orange-press disabled:opacity-60">
            <Send size={16} /> {busy === "send" ? "Sending..." : waitSend ? "Sending when uploads finish..." : "Send"}
          </button>
          <button
            disabled={!!busy}
            aria-label="More send options"
            aria-haspopup="menu"
            aria-expanded={menu?.kind === "send"}
            onClick={openMenu("send")}
            className="flex h-9 w-8 items-center justify-center rounded-r-lg border-l border-white/45 bg-orange text-white hover:bg-orange-press disabled:opacity-60"
          >
            <ChevronDown size={14} />
          </button>
        </div>
        {importance !== "normal" && (
          <span className={`ml-2 flex items-center gap-1 text-[12.5px] font-semibold ${importance === "high" ? "text-[#B3261E]" : "text-[#2F5B8A]"}`}>
            {importance === "high" ? <High size={14} /> : <Low size={14} />}
            {importance === "high" ? "High importance" : "Low importance"}
          </span>
        )}
        {plain && <span className="ml-2 text-[12.5px] text-muted">Plain text</span>}
        <span className="flex-1" />
        <span className="hidden text-xs text-muted xl:inline">Ctrl+Enter to send</span>
        <button disabled={!!busy} onClick={discard} aria-label="Discard this email" title="Discard" className={iconBtn}>
          <Trash size={18} />
        </button>
      </div>

      <div className="scroll-thin flex min-h-0 flex-1 flex-col overflow-y-auto">
        <div className="flex flex-none flex-col gap-2.5 px-4 pt-3">
          {fromOptions.length > 1 && showFrom && (
            <div className="flex items-center gap-3">
              <label htmlFor={`${uid}from`} className="flex h-[34px] w-[60px] flex-none items-center justify-center rounded-[7px] border border-line-strong bg-white text-[13.5px] font-semibold text-ink">
                From
              </label>
              <Dropdown
                id={`${uid}from`}
                label="From"
                value={from}
                options={fromOptions.map((o) => ({ value: o.address, label: o.label }))}
                onChange={changeFrom}
                className="h-[34px] flex-1 rounded-lg border border-line-strong bg-white px-2.5 text-sm hover:bg-paper"
              />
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
          {showCc && <Recipients label="Cc" value={cc} onChange={setCc} onPending={(t) => (pending.current.cc = t)} pool={pool} me={me} />}
          {showBcc && <Recipients label="Bcc" value={bcc} onChange={setBcc} onPending={(t) => (pending.current.bcc = t)} pool={pool} me={me} />}
          <div className="flex items-center gap-3 border-b border-line pb-1.5">
            <label htmlFor={`${uid}subject`} className="sr-only">
              Subject
            </label>
            <input id={`${uid}subject`} value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Add a subject" className="h-9 min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-muted" />
            {countdown > 0 ? (
              <span role="status" className="flex flex-none items-center gap-2 text-[12.5px] text-ink-soft">
                Sending in {countdown} s
                <button type="button" onClick={() => undoRef.current?.()} className="rounded-md border border-line-strong px-2 py-0.5 font-semibold text-orange-text hover:bg-bg">
                  Undo
                </button>
              </span>
            ) : waitSend ? (
              <span role="status" className="flex flex-none items-center gap-2 text-[12.5px] text-ink-soft">
                Waiting for {files.filter((f) => f.status === "uploading").length} file{files.filter((f) => f.status === "uploading").length === 1 ? "" : "s"} to finish uploading
                <button type="button" onClick={() => setWaitSend(false)} className="rounded-md border border-line-strong px-2 py-0.5 font-semibold text-orange-text hover:bg-bg">
                  Cancel
                </button>
              </span>
            ) : (
              <span role="status" className="max-w-[45%] flex-none truncate text-[12.5px] text-muted">
                {status}
              </span>
            )}
          </div>
        </div>
        <RichText ref={rich} initialHtml={firstHtml} onChange={setHtml} onState={setAt} label="Message" />
        {files.length > 0 && (
          <div className="flex-none px-4 pb-3">
            <ul className="flex flex-wrap gap-2" aria-label="Attachments">
              {files.map((f) => {
                const ext = (f.filename.split(".").pop() || "file").slice(0, 4);
                const bad = f.status === "failed";
                return (
                  <li
                    key={f.key}
                    className={`relative flex w-[250px] max-w-full items-center gap-2.5 overflow-hidden rounded-[10px] border px-2 pb-2.5 pt-2 ${bad ? "border-[#E9B4AE] bg-[#FCF1F0]" : "border-line bg-paper"}`}
                  >
                    <span className="flex h-9 w-[30px] flex-none items-center justify-center rounded-[5px] bg-[#F3D9CC] text-[10px] font-bold uppercase text-orange-text">{ext}</span>
                    <span className="flex min-w-0 flex-1 flex-col leading-tight">
                      <b className="truncate text-[12.5px] font-semibold" title={f.filename}>
                        {f.filename}
                      </b>
                      <span role={bad ? "alert" : undefined} className={`text-[11.5px] ${bad ? "text-[#B3261E]" : f.status === "done" ? "text-[#2E7D4F]" : "text-muted"}`}>
                        {f.initial && f.status === "uploading" ? `Preparing · ${mb(f.size)}` : statusLine(f, f.error)}
                      </span>
                    </span>
                    {bad && f.file && (
                      <button type="button" onClick={() => retryFile(f.key)} className="flex-none rounded-md border border-orange-line bg-white px-2 py-0.5 text-[12px] font-semibold text-orange-text hover:bg-orange-soft">
                        Retry
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label={f.status === "uploading" ? `Cancel upload of ${f.filename}` : `Remove ${f.filename}`}
                      title={f.status === "uploading" ? "Cancel" : "Remove"}
                      onClick={() => removeFile(f.key)}
                      className="flex-none rounded p-0.5 text-muted hover:bg-sand hover:text-ink"
                    >
                      <Close size={13} />
                    </button>
                    {f.status === "uploading" && !f.initial && (
                      <span aria-hidden="true" className="absolute bottom-0 left-0 h-[3px] bg-orange transition-[width] duration-300" style={{ width: `${Math.max(2, f.progress * 100)}%` }} />
                    )}
                  </li>
                );
              })}
            </ul>
            <div className="mt-2 flex items-center gap-2 text-[12px] text-muted">
              <span className="h-[5px] w-[120px] overflow-hidden rounded-full bg-sand" aria-hidden="true">
                <span className="block h-full bg-orange" style={{ width: `${Math.min(100, (total / MAX_TOTAL) * 100)}%` }} />
              </span>
              {mb(total)} of 25 MB
            </div>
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
