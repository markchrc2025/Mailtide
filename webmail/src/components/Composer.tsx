"use client";
import { usePrefs } from "@/lib/prefs";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { api, fileSize, splitAddresses, type Attachment } from "@/lib/client";
import { EMAIL_FONTS, FONT_SIZES, QUOTE_ATTR, SAID_STYLE, SIG_ATTR, defaultSignature, fontNameOf, sizeLabelOf, escapeHtml, initialBodyHtml, isEmail, linesToHtml, type Importance, type SignatureData, type Suggestion } from "@/lib/compose";
import { printEmail } from "@/lib/print";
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

type FileItem = { filename: string; contentType: string; size: number; data: string };
type MenuKind = "send" | "sig" | "emoji" | "color" | "highlight";
type MenuState = { kind: MenuKind; rect: DOMRect } | null;

const MAX = 20 * 1024 * 1024;
/** Above this, a draft is only saved when the person asks, so large files are not uploaded again and again. */
const AUTOSAVE_MAX = 5 * 1024 * 1024;
const AUTOSAVE_AFTER_MS = 8000;
const FONT_OPTIONS = EMAIL_FONTS.map((f) => ({ value: f.name, label: f.name, style: { fontFamily: f.stack } }));
const SIZE_OPTIONS = FONT_SIZES.map((z) => ({ value: z.label, label: z.label }));
const COLORS = ["#2A2420", "#B3261E", "#A3431D", "#2C6B3A", "#2F5B8A", "#6B3FA0"];
const HIGHLIGHTS = ["#FFF200", "#C8F7C5", "#CFE8FF", "#FFD6E7", "#FFE0B2"];
const EMOJI = "😀 😊 😂 🙂 😉 😍 🤔 😅 😢 😮 👍 👎 🙏 👏 💪 🙌 🎉 🔥 ⭐ ✅ ❌ ⚠️ 💡 📌 📎 📅 ⏰ ✉️ 📞 💬 ❤️ 👋".split(" ");

function toBase64(buf: ArrayBuffer): string {
  let bin = "";
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

const clock = (d: Date) => d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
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
  const [files, setFiles] = useState<FileItem[]>([]);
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

  const snapshot = () => JSON.stringify([from, to, cc, bcc, subject, html, importance, plain, files.map((f) => f.filename + f.size)]);
  /** What the email looked like when it opened (after the signature went in) and at the last save. */
  const opened = useRef<string | null>(initial.draftUid ? snapshot() : null);
  const saved = useRef<string | null>(initial.draftUid ? snapshot() : null);
  const now = snapshot();
  const changed = opened.current !== null && now !== opened.current;
  const unsaved = changed && now !== saved.current;
  const total = files.reduce((s, f) => s + f.size, 0);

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
          attachments: mode === "discard" ? [] : files.map(({ filename, contentType, data }) => ({ filename, contentType, data })),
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
    if (!unsaved || busy || autoOff || total > AUTOSAVE_MAX) return;
    const id = window.setTimeout(() => saveRef.current(), AUTOSAVE_AFTER_MS);
    return () => window.clearTimeout(id);
  }, [now, unsaved, busy, autoOff, total]);

  // A message about the address lines goes away once those lines change.
  useEffect(() => {
    setError((e) => (e === NO_RECIPIENT || e === BAD_ADDRESS ? "" : e));
  }, [to, cc, bcc]);

  async function send() {
    setError("");
    setMenu(null);
    const l = lists();
    const all = [...l.to, ...l.cc, ...l.bcc];
    if (all.length === 0) return setError(NO_RECIPIENT);
    if (all.some((a) => !isEmail(a))) return setError(BAD_ADDRESS);
    if (!subject.trim() && !(await askConfirm({ title: "Send without a subject?", confirmLabel: "Send anyway" }))) return;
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

  const status = busy === "draft" ? "Saving draft..." : savedAt ? `Draft saved at ${clock(savedAt)}` : total > AUTOSAVE_MAX && unsaved ? "Not saved yet (large attachments)" : "";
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
      className={`mx-2.5 min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-line bg-white ${active ? "flex" : "hidden"}`}
      onKeyDown={(e) => {
        if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) send();
        if (e.key === "Escape") setMenu(null);
      }}
    >
      {active && ribbonSlot && ribbon && createPortal(<RibbonModeContext.Provider value={ribbonMode}>{ribbon}</RibbonModeContext.Provider>, ribbonSlot)}
      <input ref={fileInput} type="file" multiple className="hidden" onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />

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
          <button disabled={!!busy} onClick={send} className="flex h-9 items-center gap-2 rounded-l-lg bg-orange px-3.5 text-sm font-semibold text-white hover:bg-orange-press disabled:opacity-60">
            <Send size={16} /> {busy === "send" ? "Sending..." : "Send"}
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
            ) : (
              <span role="status" className="flex-none text-[12.5px] text-muted">
                {status}
              </span>
            )}
          </div>
        </div>
        <RichText ref={rich} initialHtml={firstHtml} onChange={setHtml} onState={setAt} label="Message" />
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
