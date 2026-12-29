"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  api,
  avatarColors,
  dateGroup,
  displayName,
  longDate,
  initials,
  shortDate,
  type Folder,
  type FullMessage,
  type Thread,
  type MessageRow,
} from "@/lib/client";
import {
  Archive,
  Calendar as CalendarIcon,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clip,
  Download,
  Bullets,
  Clock,
  Feedback,
  Log,
  ReadingPaneIcon,
  Search,
  Shield,
  Tag,
  TextIcon,
  Undo,
  Upload,
  Gear,
  Keyboard,
  PaneIcon,
  Print,
  Pulse,
  RibbonIcon,
  Signature,
  Close,
  EnvelopeOpen,
  Folder as FolderIcon,
  Forward,
  Mail,
  Menu,
  Pen,
  Refresh,
  Reply,
  ReplyAll,
  RoleIcon,
  Spam,
  Star,
  Pushpin,
  Trash,
} from "./Icons";
import { Shell } from "./Shell";
import Reader, { forwardDraft, replyDraft } from "./Reader";
import Composer, { COMPOSE_TABS, type Draft, type FromOption } from "./Composer";
import { linesToHtml, unwrapSent, type SignatureData, type Suggestion } from "@/lib/compose";
import { printEmail } from "@/lib/print";
import { Btn, Dropdown, Group, SmallBtn, Menu as PopMenu, menuItem, RibbonModeContext, RibbonRow, Rows, type RibbonMode } from "./Ribbon";
import SettingsModal, { type SettingsPage } from "./SettingsModal";
import { usePrefs } from "@/lib/prefs";
import { catKey } from "@/lib/prefdefs";
import { pageCount, pinnedFirst } from "@/lib/pins";
import { askConfirm } from "./Dialogs";

/** An email being written. Each one has a tab under the reading pane. */
type OpenDraft = { id: number; draft: Draft; subject: string; savedUid?: number };

type SharedBox = { address: string; name: string; access: "read" | "sendas" | "full"; options: { showReplying?: boolean } };
type TeamRow = { thread: string; member: string; name: string; started_at?: string; at?: string };
type ListResp = { total: number; pinned?: number; page: number; pageSize: number; messages: MessageRow[] };
type Toast = { text: string; tone: "ok" | "error"; undo?: () => void } | null;
/** The right-click menu on a row: where it opened, and the rows it works on. */
type RowMenu = { rect: DOMRect; row: MessageRow; uids: number[]; move: boolean };

export default function MailApp({ email, build }: { email: string; build: string }) {
  const [folders, setFolders] = useState<Folder[]>([]);
  const [folder, setFolder] = useState("INBOX");
  const [rows, setRows] = useState<MessageRow[]>([]);
  const [total, setTotal] = useState(0);
  const [pinnedTotal, setPinnedTotal] = useState(0);
  const [rowMenu, setRowMenu] = useState<RowMenu | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(40);
  const [query, setQuery] = useState("");
  const [activeQuery, setActiveQuery] = useState("");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [selected, setSelected] = useState<number | null>(null);
  const [message, setMessage] = useState<FullMessage | null>(null);
  const [thread, setThread] = useState<FullMessage[]>([]);
  const [messageLoading, setMessageLoading] = useState(false);
  const [checked, setChecked] = useState<Set<number>>(new Set());
  const [drafts, setDrafts] = useState<OpenDraft[]>([]);
  /** The draft in front, or null while reading. */
  const [activeDraft, setActiveDraft] = useState<number | null>(null);
  const draftSeq = useRef(0);
  const closers = useRef(new Map<number, () => void>());
  const [signatures, setSignatures] = useState<SignatureData | null>(null);
  const [people, setPeople] = useState<Suggestion[]>([]);
  const peopleAsked = useRef(false);
  const [toast, setToast] = useState<Toast>(null);
  const [drawer, setDrawer] = useState(false);
  const [shared, setShared] = useState<SharedBox[]>([]);
  const [mbox, setMbox] = useState<string | null>(null);
  const [team, setTeam] = useState<{ replying: TeamRow[]; replied: TeamRow[] }>({ replying: [], replied: [] });
  const [selectedKey, setSelectedKey] = useState<string | undefined>(undefined);
  const [notReplied, setNotReplied] = useState(false);
  const box = useCallback((u: string) => (mbox ? `${u}${u.includes("?") ? "&" : "?"}mbox=${encodeURIComponent(mbox)}` : u), [mbox]);
  const sharedBox = shared.find((x) => x.address === mbox) || null;
  const [tab, setTab] = useState("Home");
  const [ribbonMode, setRibbonMode] = useState<RibbonMode>("classic");
  const [ribbonSlot, setRibbonSlot] = useState<HTMLDivElement | null>(null);
  const [showKeys, setShowKeys] = useState(false);
  /** The Settings window over the mail screen, and which of its pages is shown. */
  const [settingsPage, setSettingsPage] = useState<SettingsPage | null>(null);
  const [paneOpen, setPaneOpen] = useState(true);
  const [favOpen, setFavOpen] = useState(true);
  const [acctOpen, setAcctOpen] = useState(true);
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const [closedGroups, setClosedGroups] = useState<Set<string>>(new Set());
  // The person's settings (Settings window), saved on the server and in this browser.
  const [prefs, setPrefs] = usePrefs();
  const grouping = prefs.conversations;
  useEffect(() => setRibbonMode(prefs.ribbon === "line" ? "simplified" : "classic"), [prefs.ribbon]);
  useEffect(() => setPaneOpen(prefs.folderPaneOpen), [prefs.folderPaneOpen]);
  const toggleRibbon = () => setPrefs({ ribbon: ribbonMode === "classic" ? "line" : "tall" });
  const searchRef = useRef<HTMLInputElement>(null);
  const uidNextRef = useRef<number>(0);

  const current = folders.find((f) => f.path === folder);
  const role = current?.role ?? (folder === "INBOX" ? "inbox" : "other");

  const toastTimer = useRef<number | undefined>(undefined);
  const flash = useCallback((text: string, tone: "ok" | "error" = "ok", undo?: () => void) => {
    setToast({ text, tone, undo });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), undo ? 7000 : 3500);
  }, []);
  // Undo belongs to the folder it was offered in.
  useEffect(() => setToast((t) => (t?.undo ? null : t)), [folder, mbox]);
  const closeRowMenu = useCallback(() => setRowMenu(null), []);

  const loadFolders = useCallback(async () => {
    try {
      const r = await api<{ folders: Folder[] }>(box("/api/folders"));
      setFolders(r.folders);
    } catch (e) {
      flash((e as Error).message, "error");
    }
  }, [flash, box]);

  const listSeq = useRef(0);
  const loadList = useCallback(
    async (opts?: { quiet?: boolean }) => {
      if (!opts?.quiet) setLoading(true);
      setListError("");
      try {
        const p = new URLSearchParams({ folder, page: String(page) });
        if (activeQuery) p.set("q", activeQuery);
        if (unreadOnly) p.set("unread", "1");
        if (role === "drafts" || !grouping) p.set("group", "0");
        const seq = ++listSeq.current;
        const r = await api<ListResp>(box(`/api/messages?${p}`));
        // A slower, older answer (another folder, or the list before a setting loaded) must not replace a newer one.
        if (seq !== listSeq.current) return;
        setRows(r.messages);
        setTotal(r.total);
        setPinnedTotal(r.pinned ?? 0);
        setPageSize(r.pageSize);
      } catch (e) {
        setListError((e as Error).message);
      } finally {
        setLoading(false);
      }
    },
    [folder, page, activeQuery, unreadOnly, role, grouping, box],
  );

  useEffect(() => {
    loadFolders();
  }, [loadFolders]);

  useEffect(() => {
    api<{ shared: SharedBox[] }>("/api/shared").then((r) => setShared(r.shared)).catch(() => null);
  }, []);

  // Live team status for the open shared mailbox: who is replying, who replied.
  useEffect(() => {
    setTeam({ replying: [], replied: [] });
    if (!mbox) return;
    const es = new EventSource(`/api/presence/stream?mbox=${encodeURIComponent(mbox)}`);
    es.onmessage = (e) => {
      try {
        setTeam(JSON.parse(e.data));
      } catch {
        /* ignore a bad frame */
      }
    };
    return () => es.close();
  }, [mbox]);

  // While a reply from a shared mailbox is open, tell teammates (kept alive every 20 s).
  const teamDraft = drafts.find((d) => d.draft.from && d.draft.threadKey)?.draft;
  const presenceKey = teamDraft ? `${teamDraft.from}|${teamDraft.threadKey}` : "";
  useEffect(() => {
    if (!presenceKey) return;
    const [from, thread] = presenceKey.split("|");
    const send = (state: string) =>
      api(`/api/presence?mbox=${encodeURIComponent(from)}`, { method: "POST", body: JSON.stringify({ thread, state }) }).catch(() => null);
    send("start");
    const id = window.setInterval(() => send("beat"), 20_000);
    return () => {
      window.clearInterval(id);
      send("stop");
    };
  }, [presenceKey]);

  function switchMailbox(addr: string | null) {
    setMbox(addr);
    setFolder("INBOX");
    setFolders([]);
    setPage(1);
    setSelected(null);
    setMessage(null);
    setChecked(new Set());
    setNotReplied(false);
    setDrawer(false);
  }

  const canSend = !sharedBox || sharedBox.access !== "read";
  const fromOptions: FromOption[] = [
    { address: email, label: email },
    ...shared.filter((x) => x.access !== "read").map((x) => ({ address: x.address, label: `${x.name} <${x.address}>` })),
  ];
  /** Opens an email to write in the reading pane, with its own tab. */
  function openComposer(d: Draft) {
    const id = ++draftSeq.current;
    setDrafts((ds) => [...ds, { id, draft: d, subject: d.subject ?? "", savedUid: d.draftUid }]);
    setActiveDraft(id);
    setTab("Message");
    setDrawer(false);
    // The people to suggest are fetched once, the first time an email is written.
    if (!peopleAsked.current) {
      peopleAsked.current = true;
      api<{ people: Suggestion[] }>("/api/recipients").then((r) => setPeople(r.people)).catch(() => (peopleAsked.current = false));
    }
  }
  function closeComposer(id: number) {
    closers.current.delete(id);
    setDrafts((ds) => ds.filter((x) => x.id !== id));
    setActiveDraft((a) => (a === id ? null : a));
  }
  function compose(d: Draft) {
    openComposer(sharedBox && canSend ? { ...d, from: sharedBox.address, threadKey: d.replyToUid ? selectedKey : undefined } : d);
  }

  useEffect(() => {
    api<SignatureData>("/api/signatures")
      .then(setSignatures)
      .catch(() => setSignatures({ ready: false, signatures: [], defaults: {} }));
  }, []);

  // /mail?compose=address opens a new email to that address (from Contacts).
  useEffect(() => {
    const to = new URLSearchParams(window.location.search).get("compose");
    if (to) {
      openComposer({ to });
      window.history.replaceState(null, "", "/mail");
    }
    // Once, when the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    loadList();
  }, [loadList]);
  const loadListRef = useRef(loadList);
  loadListRef.current = loadList;

  // Settings, General, Notifications: tell the person about new email in the Inbox.
  const inboxNext = useRef(0);
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  useEffect(() => {
    if (mbox) return;
    const tick = async () => {
      try {
        const s = await api<{ uidNext: number; unseen: number }>("/api/poll?folder=INBOX");
        const before = inboxNext.current;
        inboxNext.current = s.uidNext;
        if (!before || s.uidNext <= before) return;
        const p = prefsRef.current;
        const n = s.uidNext - before;
        const text = n === 1 ? "You have a new email." : `You have ${n} new emails.`;
        if (p.sound) {
          try {
            const a = new AudioContext();
            const o = a.createOscillator();
            const g = a.createGain();
            o.frequency.value = 880;
            g.gain.setValueAtTime(0.08, a.currentTime);
            g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + 0.35);
            o.connect(g).connect(a.destination);
            o.start();
            o.stop(a.currentTime + 0.35);
          } catch {
            /* no sound available */
          }
        }
        if (p.newMailAlert === "browser" && "Notification" in window && Notification.permission === "granted" && document.hidden) new Notification("MailTide", { body: text, icon: "/favicon.ico" });
        else if (p.newMailAlert !== "none") flash(text);
      } catch {
        /* the next tick will try again */
      }
    };
    tick();
    const id = window.setInterval(tick, 30_000);
    return () => window.clearInterval(id);
  }, [mbox, flash]);

  // Check for new mail every 30 seconds while the tab is open.
  useEffect(() => {
    uidNextRef.current = 0;
    const tick = async () => {
      if (document.hidden) return;
      try {
        const s = await api<{ uidNext: number; unseen: number }>(box(`/api/poll?folder=${encodeURIComponent(folder)}`));
        if (uidNextRef.current && s.uidNext !== uidNextRef.current) {
          loadList({ quiet: true });
          loadFolders();
        }
        uidNextRef.current = s.uidNext;
      } catch {
        /* the next tick will try again */
      }
    };
    tick();
    const id = window.setInterval(tick, 30_000);
    return () => window.clearInterval(id);
  }, [folder, loadList, loadFolders]);

  const open_ = useCallback(
    async (uid: number) => {
      setSelected(uid);
      setActiveDraft(null);
      setMessageLoading(true);
      try {
        const row = rows.find((r) => r.uid === uid);
        const also = (row?.uids || []).filter((u) => u !== uid);
        // Settings, Mail, Message handling: read when opened, after 5 seconds, or only when marked.
        const peek = prefs.markRead !== "open";
        const t = await api<Thread>(box(`/api/thread/${uid}?folder=${encodeURIComponent(folder)}${also.length ? `&also=${also.join(",")}` : ""}${peek ? "&peek=1" : ""}`));
        if (mbox) t.messages = t.messages.map((x) => ({ ...x, attachments: x.attachments.map((a) => ({ ...a, url: `${a.url}&mbox=${encodeURIComponent(mbox)}` })) }));
        setSelectedKey(row?.key);
        const m = t.messages.find((x) => x.uid === t.opened.uid && x.folder === t.opened.folder) || t.messages[0];
        setThread(t.messages);
        setMessage(m);
        if (peek) {
          if (prefs.markRead === "delay" && row && !row.seen) {
            window.clearTimeout(readTimer.current);
            readTimer.current = window.setTimeout(() => {
              if (selectedRef.current === uid) actRef.current("read", [uid]);
            }, 5000);
          }
          return;
        }
        setRows((rs) => rs.map((r) => (r.uid === uid ? { ...r, seen: true } : r)));
        // Opening a conversation reads all of it, like Outlook.
        const unreadOthers = t.messages.filter((x) => x.folder === folder && x.unread && x.uid !== uid).map((x) => x.uid);
        if (unreadOthers.length)
          api(box("/api/actions"), { method: "POST", body: JSON.stringify({ folder, uids: unreadOthers, action: "read" }) })
            .then(() => loadFolders())
            .catch(() => null);
        setFolders((fs) =>
          fs.map((f) => (f.path === folder && rows.find((r) => r.uid === uid && !r.seen) ? { ...f, unseen: Math.max(0, f.unseen - 1) } : f)),
        );
      } catch (e) {
        flash((e as Error).message, "error");
        setSelected(null);
      } finally {
        setMessageLoading(false);
      }
    },
    [folder, rows, flash, loadFolders, box, mbox, prefs.markRead],
  );
  const openRef = useRef(open_);
  openRef.current = open_;
  const readTimer = useRef<number | undefined>(undefined);
  const selectedRef = useRef<number | null>(null);
  selectedRef.current = selected;

  const act = useCallback(
    async (action: string, picked: number[], target?: string) => {
      // A list row stands for its whole conversation.
      const uids = [...new Set(picked.flatMap((u) => rows.find((r) => r.uid === u)?.uids ?? [u]))];
      if (!uids.length) return;
      const hit = (r: MessageRow) => (r.uids ?? [r.uid]).some((u) => uids.includes(u));
      try {
        const r = await api<{ moved: string | null; deleted: boolean }>(box("/api/actions"), {
          method: "POST",
          body: JSON.stringify({ folder, uids, action, target }),
        });
        if (r.moved || r.deleted) {
          const order = rows.filter((x) => !hit(x) || (selected !== null && (x.uids ?? [x.uid]).includes(selected)));
          const at = selected === null ? -1 : order.findIndex((x) => (x.uids ?? [x.uid]).includes(selected));
          const left = order.filter((x) => !hit(x));
          setRows((rs) => rs.filter((x) => !hit(x)));
          setTotal((t) => Math.max(0, t - uids.length));
          if (selected && uids.includes(selected)) {
            // Settings, Mail, Reading pane: open the next or previous email, or go back to the list.
            const nextRow = at < 0 ? undefined : prefs.afterMove === "next" ? left[at] : prefs.afterMove === "previous" ? left[at - 1] : undefined;
            setSelected(null);
            setMessage(null);
            if (nextRow) window.setTimeout(() => openRef.current(nextRow.uid), 0);
          }
          const label: Record<string, string> = { archive: "Archived", trash: r.deleted ? "Deleted for good" : "Moved to Trash", spam: "Marked as spam", notspam: "Moved to Inbox", move: "Moved" };
          flash(`${label[action] ?? "Done"}${picked.length > 1 ? ` (${picked.length})` : ""}`);
          setChecked(new Set());
        } else {
          // Read, unread and star keep the ticks, so a second action (Archive, Move) can follow as in Outlook.
          setRows((rs) =>
            rs.map((x) =>
              hit(x)
                ? { ...x, seen: action === "read" ? true : action === "unread" ? false : x.seen, flagged: action === "flag" ? true : action === "unflag" ? false : x.flagged }
                : x,
            ),
          );
          if (message && uids.includes(message.uid) && (action === "flag" || action === "unflag")) setMessage({ ...message, flagged: action === "flag" });
        }
        loadFolders();
      } catch (e) {
        flash((e as Error).message, "error");
      }
    },
    [folder, selected, message, flash, loadFolders, rows, box, prefs.afterMove],
  );
  const actRef = useRef(act);
  actRef.current = act;

  /** Pins to, or takes off, the top of the folder (MTD-138). A conversation is pinned by the row's newest email. */
  const pin = useCallback(
    async (on: boolean, picked: number[], undoing = false) => {
      const uids = on ? [...new Set(picked)] : [...new Set(picked.flatMap((u) => rows.find((r) => (r.uids ?? [r.uid]).includes(u))?.uids ?? [u]))];
      if (!uids.length) return;
      try {
        await api(box("/api/actions"), { method: "POST", body: JSON.stringify({ folder, uids, action: on ? "pin" : "unpin" }) });
        setRows((rs) => {
          const next = rs.map((r) => ((r.uids ?? [r.uid]).some((u) => uids.includes(u)) ? { ...r, pinned: on } : r));
          // An unpinned email goes back to its place by date at once; the reload below then confirms the order.
          return on ? next : pinnedFirst(next.sort((a, b) => Date.parse(b.date) - Date.parse(a.date) || b.uid - a.uid));
        });
        const n = picked.length > 1 ? ` (${picked.length})` : "";
        if (undoing) flash("Undone");
        else flash(on ? `Pinned to the top of ${current?.name ?? "this folder"}${n}` : `Unpinned${n}`, "ok", () => pinRef.current(!on, picked, true));
        loadListRef.current({ quiet: true });
      } catch (e) {
        flash((e as Error).message, "error");
      }
    },
    [folder, rows, box, flash, current?.name],
  );
  const pinRef = useRef(pin);
  pinRef.current = pin;

  /** Adds or removes a category (an IMAP keyword) on the chosen emails. */
  async function categorize(key: string, on: boolean) {
    const uids = [...new Set(targets.flatMap((u) => rows.find((r) => r.uid === u)?.uids ?? [u]))];
    if (!uids.length) return;
    try {
      await api(box("/api/actions"), { method: "POST", body: JSON.stringify({ folder, uids, action: on ? "cat" : "uncat", target: key }) });
      setRows((rs) => rs.map((r) => ((r.uids ?? [r.uid]).some((u) => uids.includes(u)) ? { ...r, cats: on ? [...new Set([...(r.cats ?? []), key])] : (r.cats ?? []).filter((x) => x !== key) } : r)));
    } catch (e) {
      flash((e as Error).message, "error");
    }
  }

  /** Puts the sender on the blocked list (Settings, Mail, Junk email) and moves this email to Junk. */
  async function blockSender() {
    const sender = message?.from[0]?.address;
    if (!sender || !message) return;
    if (!(await askConfirm({ title: `Block ${sender}?`, message: "Email from this sender will go to your Junk folder. You can undo this in Settings, Mail, Junk email.", confirmLabel: "Block" }))) return;
    try {
      await api("/api/account/junk", { method: "POST", body: JSON.stringify({ add: "blocked", value: sender.toLowerCase() }) });
      if (role !== "junk") await act("spam", [message.uid]);
      flash(`Blocked ${sender}`);
    } catch (e) {
      flash((e as Error).message, "error");
    }
  }

  function switchFolder(path: string) {
    setFolder(path);
    setPage(1);
    setSelected(null);
    setMessage(null);
    setChecked(new Set());
    setQuery("");
    setActiveQuery("");
    setDrawer(false);
  }

  function runSearch(e?: React.FormEvent) {
    e?.preventDefault();
    setPage(1);
    setActiveQuery(query.trim());
  }

  const targets = checked.size ? [...checked] : selected ? [selected] : [];
  const targetRows = rows.filter((r) => targets.includes(r.uid));
  const pinnedAll = (uids: number[]) => uids.length > 0 && uids.every((u) => rows.find((r) => (r.uids ?? [r.uid]).includes(u))?.pinned);
  const allTargetsPinned = pinnedAll(targets);

  // Keyboard shortcuts: Alt+P pin, c compose, / or Ctrl/Cmd+K search, e archive, # delete, j/k move.
  useEffect(() => {
    function onKey(ev: KeyboardEvent) {
      const t = ev.target as HTMLElement;
      if (!prefs.shortcuts || ev.defaultPrevented) return;
      // While a window such as Settings is open, its keys are its own (MTD-135).
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      const typing = t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable);
      if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === "k") {
        ev.preventDefault();
        searchRef.current?.focus();
        return;
      }
      // A ticked box has the focus after picking several emails; that is not typing.
      const inBox = t instanceof HTMLInputElement && t.type === "checkbox";
      if (typing && !inBox) return;
      // ev.code, because Alt+P types another character on a Mac.
      if (ev.altKey && !ev.ctrlKey && !ev.metaKey && ev.code === "KeyP") {
        ev.preventDefault();
        if (targets.length && activeDraft === null) pin(!allTargetsPinned, targets);
        return;
      }
      if (typing) return;
      if (ev.key === "/") {
        ev.preventDefault();
        searchRef.current?.focus();
      } else if (ev.key === "c" && !ev.metaKey && !ev.ctrlKey && !ev.altKey) {
        // Stop the "c" from landing in the To field that opens with focus.
        ev.preventDefault();
        compose({});
      } else if (ev.key === "e" && selected) {
        act("archive", [selected]);
      } else if (ev.key === "#" && selected) {
        act("trash", [selected]);
      } else if (ev.key === "j" || ev.key === "k") {
        const i = rows.findIndex((r) => r.uid === selected);
        const next = rows[ev.key === "j" ? i + 1 : Math.max(0, i - 1)];
        if (next) open_(next.uid);
      } else if (ev.key === "Escape" && selected && activeDraft === null) {
        setSelected(null);
        setMessage(null);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // compose reads the open mailbox; it is safe to use the one from this render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, selected, checked, activeDraft, act, pin, open_, mbox, prefs.shortcuts]);

  // The writing tabs exist only while an email being written is in front.
  /* One tab for what is being read and one for each email being written, as in Outlook. */
  const tabStrip =
    drafts.length > 0 ? (
      <div role="tablist" aria-label="Open items" className="scroll-thin flex flex-none items-center gap-1.5 overflow-x-auto px-2.5 pb-2.5 pt-2">
        <button
          role="tab"
          aria-selected={activeDraft === null}
          onClick={() => setActiveDraft(null)}
          className={`flex h-[34px] max-w-[260px] flex-none items-center gap-2 rounded-lg border border-line-strong px-3 text-[13.5px] ${
            activeDraft === null ? "bg-white font-semibold shadow-[inset_0_-3px_0_#E8693A]" : "bg-sand hover:bg-white"
          }`}
        >
          <Mail size={16} className="flex-none text-ink-soft" />
          <span className="truncate">{message ? message.subject : (current?.name ?? "Inbox")}</span>
        </button>
        {drafts.map((d) => {
          const on = activeDraft === d.id;
          return (
            <span key={d.id} className={`flex h-[34px] flex-none items-center overflow-hidden rounded-lg border border-line-strong text-[13.5px] ${on ? "bg-white shadow-[inset_0_-3px_0_#E8693A]" : "bg-sand hover:bg-white"}`}>
              <button role="tab" aria-selected={on} onClick={() => setActiveDraft(d.id)} className={`flex h-full max-w-[240px] items-center gap-2 pl-3 pr-1 ${on ? "font-semibold" : ""}`}>
                <Pen size={15} className="flex-none text-orange-text" />
                <span className="truncate">{d.subject.trim() || "(No subject)"}</span>
              </button>
              <button
                aria-label={`Close ${d.subject.trim() || "this email"}. It is saved to Drafts.`}
                title="Close (saved to Drafts)"
                onClick={() => closers.current.get(d.id)?.()}
                className="flex h-full w-[30px] items-center justify-center text-muted hover:text-ink"
              >
                <Close size={14} />
              </button>
            </span>
          );
        })}
      </div>
    ) : null;

  const composing = activeDraft !== null;
  const ribbonTabs = ["File", "Home", "View", "Help", ...(composing ? COMPOSE_TABS : [])];
  const shownTab = ribbonTabs.includes(tab) ? tab : "Home";
  const composeTabShown = (COMPOSE_TABS as readonly string[]).includes(shownTab);

  function printOpen() {
    if (!message) return;
    const names = (l: { name: string; address: string }[]) => l.map((a) => (a.name ? `${a.name} <${a.address}>` : a.address)).join(", ");
    const ok = printEmail(message.subject, [["From", names(message.from)], ["To", names(message.to)], ["Cc", names(message.cc)], ["Date", longDate(message.date)]], message.html || linesToHtml(message.text));
    if (!ok) flash("The print window was blocked. Allow pop-ups for MailTide and try again.", "error");
  }
  function saveAsFile() {
    if (message) window.location.href = box(`/api/messages/${message.uid}?folder=${encodeURIComponent(message.folder)}&raw=1`);
  }
  async function checkConnection() {
    try {
      await api("/api/health");
      await api(box(`/api/poll?folder=${encodeURIComponent(folder)}`));
      flash(`Connected. MailTide ${build} reaches the mail server.`);
    } catch (e) {
      flash(`Not connected: ${(e as Error).message}`, "error");
    }
  }

  const pages = pageCount(total, pinnedTotal, pageSize);
  const inboxUnseen = folders.find((f) => f.role === "inbox")?.unseen ?? 0;
  const allChecked = rows.length > 0 && rows.every((r) => checked.has(r.uid));
  const title = activeQuery ? `Results for "${activeQuery}"` : current?.name ?? "Inbox";

  useEffect(() => {
    document.title = inboxUnseen ? `(${inboxUnseen}) MailTide` : "MailTide";
  }, [inboxUnseen]);

  const nowMs = Date.now();
  const tracksReplies = !!sharedBox && role !== "sent" && role !== "drafts";
  const teamStatus = (key?: string, answered?: boolean): { text: string; tone: "open" | "done" | "busy" } | null => {
    // Reply status is about mail people sent to the team, not the team's own Sent or Drafts (MTD-104).
    if (!sharedBox || !key || !tracksReplies) return null;
    const busy = team.replying.filter((r) => r.thread === key);
    if (busy.length) return { text: `${busy.map((b) => (b.member === email ? "You" : b.name)).join(", ")} ${busy.length === 1 && busy[0].member !== email ? "is" : "are"} replying now`, tone: "busy" };
    const done = team.replied.find((r) => r.thread === key);
    if (done) {
      const mins = Math.round((nowMs - new Date(done.at || "").getTime()) / 60000);
      return { text: `Replied by ${done.member === email ? "you" : done.name}${mins < 1 ? ", just now" : `, ${shortDate(done.at || "")}`}`, tone: "done" };
    }
    if (answered) return { text: "Replied", tone: "done" };
    return { text: "Not replied yet", tone: "open" };
  };
  const visibleRows = notReplied && tracksReplies ? rows.filter((r) => teamStatus(r.key, r.answered)?.tone === "open") : rows;
  const othersReplying = sharedBox && selectedKey ? team.replying.filter((r) => r.thread === selectedKey && r.member !== email) : [];

  const allTargetsRead = targetRows.length > 0 && targetRows.every((r) => r.seen);
  const allTargetsStarred = targetRows.length > 0 && targetRows.every((r) => r.flagged);
  const moveTargets = folders.filter((f) => f.path !== folder);
  const favorites = (["inbox", "sent", "drafts"] as const).map((r) => folders.find((f) => f.role === r)).filter(Boolean) as Folder[];

  // Rows grouped by day, like Outlook (Today, Yesterday, This week...).
  const groups: { label: string; rows: MessageRow[] }[] = [];
  // Pinned emails come first, in their own group. Search results keep their normal order.
  const pinnedRows = activeQuery ? [] : visibleRows.filter((r) => r.pinned);
  if (pinnedRows.length) groups.push({ label: "Pinned", rows: pinnedRows });
  for (const r of visibleRows) {
    if (pinnedRows.length && r.pinned) continue;
    const label = prefs.dateHeaders ? dateGroup(r.date) : pinnedRows.length ? "Other emails" : "";
    const g = groups[groups.length - 1];
    if (g && g.label === label) g.rows.push(r);
    else groups.push({ label, rows: [r] });
  }

  const folderButton = (f: Folder, key: string) => {
    const on = f.path === folder && !activeQuery;
    const showCount = f.unseen > 0 && f.role !== "sent" && f.role !== "trash" && f.role !== "drafts";
    return (
      <button
        key={key}
        onClick={() => switchFolder(f.path)}
        className={`flex h-9 w-full items-center gap-2.5 rounded-lg pl-3.5 pr-3 text-left text-sm ${on ? "bg-[#FBF3EE] font-semibold shadow-[inset_3px_0_0_#E8693A]" : "hover:bg-white/70"}`}
      >
        <span className="text-ink-soft">
          <RoleIcon role={f.role} />
        </span>
        <span className="flex-1 truncate">{f.name}</span>
        {showCount && <span className="text-[12.5px] font-bold text-orange-text">{f.unseen}</span>}
      </button>
    );
  };

  const section = (label: string, open: boolean, toggle: () => void) => (
    <button onClick={toggle} aria-expanded={open} className="flex w-full items-center gap-1.5 px-2 pb-1.5 pt-3 text-left text-[13px] font-semibold text-ink-soft">
      {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
      <span className="truncate">{label}</span>
    </button>
  );

  return (
    <Shell
      active="mail"
      unread={inboxUnseen}
      build={build}
      onSettings={() => setSettingsPage("account")}
      search={{
        value: query,
        onChange: setQuery,
        onSubmit: () => runSearch(),
        onClear: () => {
          setQuery("");
          setActiveQuery("");
        },
        inputRef: searchRef,
        placeholder: "Search mail",
      }}
    >
      {/* Ribbon: File, Home, View and Help always; Message, Insert, Format text and Options while an email is being written. */}
      <RibbonModeContext.Provider value={ribbonMode}>
        <div className="mx-2.5 mt-2 flex flex-none flex-col rounded-xl border border-line bg-white px-2 pb-1 pt-0.5">
          <div className="flex items-center gap-0.5">
            <button
              onClick={() => (window.innerWidth < 1024 ? setDrawer(true) : setPaneOpen((v) => !v))}
              aria-label="Show or hide the folder pane"
              title="Show or hide the folder pane"
              className="flex h-[34px] w-9 flex-none items-center justify-center rounded-lg text-ink-soft hover:bg-bg"
            >
              <Menu size={18} />
            </button>
            <div role="tablist" aria-label="Ribbon" className="scroll-thin flex min-w-0 gap-0.5 overflow-x-auto whitespace-nowrap text-sm">
              {ribbonTabs.map((t) => (
                <button
                  key={t}
                  role="tab"
                  aria-selected={shownTab === t}
                  onClick={() => setTab(t)}
                  className={`flex-none px-2.5 py-[7px] ${shownTab === t ? "font-semibold shadow-[inset_0_-2px_0_#E8693A]" : "text-muted hover:text-ink"}`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-end gap-1.5">
            <div className="scroll-thin flex min-w-0 flex-1 overflow-x-auto">
              {shownTab === "File" && (
                <RibbonRow>
                  <Group label="This email">
                    <Btn disabled={!message} icon={<Print size={17} />} label="Print" onClick={printOpen} />
                    <Btn disabled={!message} icon={<Download size={17} />} label="Save as .eml" onClick={saveAsFile} />
                    <Btn soon icon={<Upload size={17} />} label="Import mail" />
                  </Group>
                  <Group label="Account">
                    <Btn icon={<Signature size={17} />} label="Signatures" onClick={() => setSettingsPage("signatures")} />
                    <Btn icon={<Gear size={17} />} label="Settings" onClick={() => setSettingsPage("messagelist")} />
                  </Group>
                </RibbonRow>
              )}
              {shownTab === "Home" && (
                <RibbonRow>
                  <Group label="New">
                    <Btn primary icon={<Pen size={17} />} label="New email" onClick={() => compose({})} />
                    <Btn icon={<CalendarIcon size={17} />} label="New event" onClick={() => (window.location.href = "/calendar?new=1")} />
                  </Group>
                  <Group label="Delete">
                    <Btn disabled={!targets.length} icon={<Trash size={17} />} label={role === "trash" ? "Delete for good" : "Delete"} onClick={() => act("trash", targets)} />
                    {role !== "archive" && <Btn disabled={!targets.length} icon={<Archive size={17} />} label="Archive" onClick={() => act("archive", targets)} />}
                    <Btn disabled={!targets.length} icon={<Spam size={17} />} label={role === "junk" ? "Not spam" : "Spam"} onClick={() => act(role === "junk" ? "notspam" : "spam", targets)} />
                    <Btn disabled={!message} icon={<Shield size={17} />} label="Block sender" onClick={blockSender} />
                  </Group>
                  <Group label="Respond">
                    <Btn disabled={!message} icon={<Reply size={17} />} label="Reply" onClick={() => message && compose(replyDraft(latestFromOthers(), email, false))} />
                    <Btn disabled={!message} icon={<ReplyAll size={17} />} label="Reply all" onClick={() => message && compose(replyDraft(latestFromOthers(), email, true))} />
                    <Btn disabled={!message} icon={<Forward size={17} />} label="Forward" onClick={() => message && compose(forwardDraft(message))} />
                  </Group>
                  <Group label="Move">
                    <Rows>
                      <span className="flex flex-none items-center gap-1.5 text-ink-soft">
                        <FolderIcon size={17} />
                        <Dropdown
                          id="mt-move"
                          label="Move to folder"
                          value={null}
                          placeholder="Move to"
                          disabled={!targets.length}
                          options={moveTargets.map((f) => ({ value: f.path, label: f.name }))}
                          onChange={(path) => act("move", targets, path)}
                          className="h-[30px] w-[130px] rounded-lg border border-line-strong bg-white px-2 text-[13.5px] text-ink hover:bg-paper"
                        />
                      </span>
                      <SmallBtn icon={<Log size={15} />} label="Rules" onClick={() => setSettingsPage("rules")} />
                    </Rows>
                  </Group>
                  <Group label="Tags">
                    <Btn disabled={!targets.length} icon={<EnvelopeOpen size={17} />} label={allTargetsRead ? "Mark unread" : "Mark read"} onClick={() => act(allTargetsRead ? "unread" : "read", targets)} />
                    <Btn disabled={!targets.length} icon={<Star size={17} filled={allTargetsStarred} />} label={allTargetsStarred ? "Unstar" : "Star"} onClick={() => act(allTargetsStarred ? "unflag" : "flag", targets)} />
                    <span className="flex flex-none items-center gap-1.5 self-center text-ink-soft">
                      <Tag size={17} />
                      <Dropdown
                        id="mt-categorize"
                        label="Categorize"
                        value={null}
                        placeholder="Categorize"
                        disabled={!targets.length}
                        options={[
                          ...prefs.categories.map((c) => ({ value: catKey(c.name), label: `${targetRows.length && targetRows.every((r) => r.cats?.includes(catKey(c.name))) ? "✓ " : ""}${c.name}`, style: { borderLeft: `4px solid ${c.color}` } })),
                          { value: "__clear__", label: "Clear categories" },
                          { value: "__manage__", label: "Manage categories" },
                        ]}
                        onChange={(k) => {
                          if (k === "__manage__") return setSettingsPage("categories");
                          if (k === "__clear__") return prefs.categories.forEach((c) => categorize(catKey(c.name), false));
                          categorize(k, !(targetRows.length && targetRows.every((r) => r.cats?.includes(k))));
                        }}
                        className="h-[30px] w-[130px] rounded-lg border border-line-strong bg-white px-2 text-[13.5px] text-ink hover:bg-paper"
                      />
                    </span>
                    <Btn disabled={!targets.length} icon={<Pushpin size={17} filled={allTargetsPinned} />} label={allTargetsPinned ? "Unpin" : "Pin"} title="Keep on top of this folder (Alt+P)" onClick={() => pin(!allTargetsPinned, targets)} />
                    <Btn soon icon={<Clock size={17} />} label="Snooze" caret />
                  </Group>
                  <Group label="Print">
                    <Btn disabled={!message} icon={<Print size={17} />} label="Print" onClick={printOpen} />
                  </Group>
                  <Group label="Undo">
                    <Btn soon icon={<Undo size={17} />} label="Undo" />
                  </Group>
                </RibbonRow>
              )}
              {shownTab === "View" && (
                <RibbonRow>
                  <Group label="Messages">
                    <Btn pressed={grouping} icon={<EnvelopeOpen size={17} />} label="Conversations" title={grouping ? "Replies show as one row. Click to show emails one by one." : "Click to group replies into conversations."} onClick={() => setPrefs({ conversations: !grouping })} />
                    <Btn soon icon={<TextIcon size={17} />} label="Message preview" caret />
                    <Btn soon icon={<Search size={17} />} label="Zoom" />
                    <Btn icon={<Refresh size={17} />} label="Sync" onClick={() => { loadList(); loadFolders(); }} />
                  </Group>
                  <Group label="Layout">
                    <Btn icon={<RibbonIcon size={17} />} label={ribbonMode === "classic" ? "Simplified ribbon" : "Classic ribbon"} onClick={toggleRibbon} />
                    <Btn pressed={paneOpen} icon={<PaneIcon size={17} />} label="Folder pane" onClick={() => setPaneOpen((v) => !v)} />
                    <Btn soon icon={<ReadingPaneIcon size={17} />} label="Reading pane" caret />
                    <Btn soon icon={<Bullets size={17} />} label="Density" caret />
                  </Group>
                </RibbonRow>
              )}
              {shownTab === "Help" && (
                <RibbonRow>
                  <Group label="Help">
                    <Btn pressed={showKeys} icon={<Keyboard size={17} />} label="Keyboard shortcuts" onClick={() => setShowKeys((v) => !v)} />
                    <Btn icon={<Feedback size={17} />} label="Send feedback" onClick={() => compose({ to: "support@sentire.solutions", subject: "MailTide feedback" })} />
                    <Btn icon={<Pulse size={17} />} label="Connection check" onClick={checkConnection} />
                  </Group>
                  <span className="flex flex-none items-center self-center px-2 text-[13px] text-ink-soft">
                    {showKeys ? "c new email, / search, j and k next and previous, e archive, # delete, Alt+P pin or unpin, Ctrl+Enter send." : `MailTide ${build}`}
                  </span>
                </RibbonRow>
              )}
              <div ref={setRibbonSlot} className={composeTabShown ? "flex min-w-0 flex-1" : "hidden"} />
            </div>
            <button
              onClick={toggleRibbon}
              aria-label={ribbonMode === "classic" ? "Collapse the ribbon to one line" : "Expand the ribbon"}
              title={ribbonMode === "classic" ? "Collapse the ribbon" : "Expand the ribbon"}
              className="mb-0.5 flex h-[30px] w-[30px] flex-none items-center justify-center rounded-[7px] text-ink-soft hover:bg-bg"
            >
              {ribbonMode === "classic" ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>
          </div>
        </div>
      </RibbonModeContext.Provider>

      <div className="mt-2 flex min-h-0 flex-1">
        {/* Folder pane */}
        {drawer && <div className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={() => setDrawer(false)} />}
        <nav
          aria-label="Folders"
          className={`scroll-thin fixed inset-y-0 left-0 z-40 w-[248px] flex-col gap-0.5 overflow-y-auto bg-bg px-2 pb-3 pt-2 transition-transform lg:static lg:z-auto lg:w-[236px] lg:flex-none lg:translate-x-0 ${
            drawer ? "flex translate-x-0" : "flex -translate-x-full"
          } ${paneOpen ? "" : "lg:hidden"}`}
        >
          {folders.length === 0 && <span className="px-3 py-2 text-[13px] text-muted">Loading folders...</span>}
          {!mbox && prefs.favorites && favorites.length > 0 && section("Favorites", favOpen, () => setFavOpen((v) => !v))}
          {!mbox && prefs.favorites && favOpen && favorites.map((f) => folderButton(f, `fav:${f.path}`))}
          {section(email, !mbox && acctOpen, () => (mbox ? switchMailbox(null) : setAcctOpen((v) => !v)))}
          {!mbox && acctOpen && folders.map((f) => folderButton(f, f.path))}
          {shared.map((x) => {
            const on = mbox === x.address;
            return (
              <div key={x.address}>
                <button onClick={() => (on ? null : switchMailbox(x.address))} aria-expanded={on} className="flex w-full items-center gap-1.5 px-2 pb-1 pt-3.5 text-left text-[13px] font-semibold text-ink-soft">
                  {on ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                  <span className="flex-1 truncate">{x.name}</span>
                  <span className="rounded-[5px] bg-[#DDE7F3] px-1.5 text-[11px] font-semibold text-[#2F5B8A]">Shared</span>
                </button>
                {on && (
                  <>
                    <span className="block truncate pb-1.5 pl-7 pr-3 text-xs text-muted">{x.address}</span>
                    {folders.map((f) => folderButton(f, `${x.address}:${f.path}`))}
                    <div className="mx-1.5 mt-3.5 rounded-[10px] border border-line bg-paper px-3 py-2.5 text-[12.5px] leading-snug text-ink-soft">
                      Your access: <b>{x.access === "full" ? "Full" : x.access === "sendas" ? "Send as" : "Read"}</b>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </nav>
        {/* Message list */}
        <section
          aria-label="Message list"
          className={`flex min-w-0 flex-1 flex-col border-x border-line bg-white md:max-w-[440px] md:flex-none md:basis-[400px] ${selected || activeDraft !== null ? "hidden md:flex" : "flex"}`}
        >
          <div className="flex items-center gap-1 px-3 pb-1.5 pt-2.5">
            <input
              type="checkbox"
              aria-label="Select all"
              checked={allChecked}
              onChange={() => setChecked(allChecked ? new Set() : new Set(rows.map((r) => r.uid)))}
              className="mx-1.5 h-4 w-4 accent-[#E8693A]"
            />
            {checked.size > 0 ? (
              <span className="flex-1 truncate px-1 text-sm font-semibold">{checked.size} selected</span>
            ) : (
              <>
                {sharedBox && <b className="mr-1 truncate font-head text-[15px] font-semibold">{sharedBox.name}</b>}
                {(
                  [
                    ["All", false, false],
                    ["Unread", true, false],
                    ...(tracksReplies ? [["Not replied", false, true]] : []),
                  ] as [string, boolean, boolean][]
                ).map(([label, val, nr]) => {
                  const on = nr ? notReplied : !notReplied && unreadOnly === val;
                  return (
                    <button
                      key={label}
                      onClick={() => {
                        setUnreadOnly(val);
                        setNotReplied(nr);
                        setPage(1);
                      }}
                      className={`whitespace-nowrap px-2 py-1.5 text-[14.5px] ${on ? "font-semibold shadow-[inset_0_-2px_0_#E8693A]" : "text-muted hover:text-ink"}`}
                    >
                      {label}
                    </button>
                  );
                })}
                <span className="flex-1 truncate pl-2 text-right text-[12.5px] text-muted">
                  {title} · {total}
                </span>
              </>
            )}
            <button onClick={() => { loadList(); loadFolders(); }} aria-label="Refresh" title="Refresh" className="rounded-lg p-2 text-muted hover:bg-bg hover:text-ink">
              <Refresh size={16} />
            </button>
          </div>

          <div className="scroll-thin flex-1 overflow-y-auto">
            {loading && rows.length === 0 && <ListSkeleton />}
            {listError && (
              <div className="m-4 rounded-xl border border-orange-line bg-orange-soft p-3 text-[13px] text-orange-text">
                {listError}{" "}
                <button className="ml-1 font-semibold underline" onClick={() => loadList()}>
                  Try again
                </button>
              </div>
            )}
            {!loading && !listError && rows.length === 0 && (
              <div className="flex flex-col items-center gap-1 px-6 py-16 text-center">
                <b className="font-head text-[15px]">{activeQuery ? "No emails match your search" : unreadOnly ? "You're all caught up" : "Nothing here yet"}</b>
                <span className="text-[13px] text-muted">{activeQuery ? "Try other words, a name or an email address." : "New emails will show up here."}</span>
              </div>
            )}
            {groups.map((g, gi) => {
              const isPinned = pinnedRows.length > 0 && g.rows === pinnedRows;
              const closed = isPinned ? !prefs.pinnedOpen : closedGroups.has(g.label);
              return (
                <div key={`${gi}:${g.label}`}>
                  {g.label && (<button
                    onClick={() =>
                      isPinned ? setPrefs({ pinnedOpen: closed }) : setClosedGroups((s) => {
                        const n = new Set(s);
                        if (n.has(g.label)) n.delete(g.label);
                        else n.add(g.label);
                        return n;
                      })
                    }
                    aria-expanded={!closed}
                    className="flex w-full items-center gap-1.5 border-t border-line-faint px-3.5 pb-1.5 pt-2.5 text-left text-[13px] font-semibold text-ink-soft"
                  >
                    {closed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
                    {g.label}
                    {isPinned && <span className="font-normal text-muted">{g.rows.length}</span>}
                  </button>)}
                  {!closed &&
                    g.rows.map((m) => {
                      const who = role === "sent" || role === "drafts" ? m.to[0] : m.from[0];
                      const [bg, fg] = avatarColors(who?.address || "?");
                      const isSel = m.uid === selected || (m.uids ?? []).includes(selected ?? -1);
                      const count = m.count ?? 1;
                      const open = expanded.has(m.uid);
                      // Settings, Mail, Conditional formatting: the first matching rule colours the row.
                      const rule = prefs.formatRules.find((x) => {
                        const hay = x.field === "from" ? m.from.map((a) => `${a.name} ${a.address}`).join(" ") : m.subject;
                        return hay.toLowerCase().includes(x.contains.toLowerCase());
                      });
                      return (
                        <div key={m.uid} className="border-t border-line-faint">
                          <div
                            className={`group flex cursor-pointer gap-2 py-[11px] pl-1.5 pr-3.5 ${
                              isSel ? "bg-[#FBF3EE] shadow-[inset_3px_0_0_#E8693A]" : !m.seen ? "bg-white shadow-[inset_3px_0_0_#E8693A] hover:bg-paper" : "bg-white hover:bg-paper"
                            }`}
                            style={rule && !isSel ? { boxShadow: `inset 3px 0 0 ${rule.color}`, background: `${rule.color}14` } : undefined}
                            onClick={() => (role === "drafts" ? openDraft(m.uid) : open_(m.uid))}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              // Right-clicking one of several ticked emails works on all of them, like Outlook.
                              const uids = checked.has(m.uid) ? [...checked] : [m.uid];
                              const y = Math.max(8, Math.min(e.clientY, window.innerHeight - 350));
                              setRowMenu({ rect: new DOMRect(e.clientX, y - 4, 0, 0), row: m, uids, move: false });
                            }}
                          >
                            {count > 1 ? (
                              <button
                                aria-label={open ? "Collapse conversation" : "Expand conversation"}
                                aria-expanded={open}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setExpanded((s) => {
                                    const n = new Set(s);
                                    if (n.has(m.uid)) n.delete(m.uid);
                                    else n.add(m.uid);
                                    return n;
                                  });
                                }}
                                className="flex h-9 w-[18px] flex-none items-center justify-center text-muted hover:text-ink"
                              >
                                {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                              </button>
                            ) : (
                              <span className="w-[18px] flex-none" />
                            )}
                            <div className="relative flex-none">
                              <div
                                className="flex h-9 w-9 items-center justify-center rounded-full font-head text-[12.5px] font-semibold group-hover:hidden"
                                style={{ background: bg, color: fg, display: checked.has(m.uid) ? "none" : undefined }}
                              >
                                {initials(who)}
                              </div>
                              <label className={`h-9 w-9 items-center justify-center ${checked.has(m.uid) ? "flex" : "hidden group-hover:flex"}`} onClick={(e) => e.stopPropagation()}>
                                <input
                                  type="checkbox"
                                  aria-label="Select"
                                  checked={checked.has(m.uid)}
                                  onChange={() => {
                                    const n = new Set(checked);
                                    if (n.has(m.uid)) n.delete(m.uid);
                                    else n.add(m.uid);
                                    setChecked(n);
                                  }}
                                  className="h-4 w-4 accent-[#E8693A]"
                                />
                              </label>
                            </div>
                            <div className="flex min-w-0 flex-1 flex-col gap-[2px]">
                              <div className="flex items-baseline gap-2">
                                <b className={`flex-1 truncate text-sm text-ink ${m.seen ? "font-normal" : "font-semibold"}`}>
                                  {role === "sent" || role === "drafts" ? `To: ${displayName(who)}` : displayName(who)}
                                </b>
                                {count > 1 && (
                                  <span className="flex-none rounded-[5px] bg-sand px-1.5 text-[11px] font-bold leading-[17px] text-muted" aria-label={`${count} emails in this conversation`}>
                                    {count}
                                  </span>
                                )}
                                {m.attachments && <Clip size={13} className="flex-none text-muted" />}
                              </div>
                              <div className="flex items-baseline gap-2">
                                <span className={`flex-1 truncate text-[13.5px] ${m.seen ? "font-normal text-ink" : "font-semibold text-orange-text"}`} style={rule ? { color: rule.color } : undefined}>{m.subject}</span>
                                {prefs.categories
                                  .filter((c) => m.cats?.includes(catKey(c.name)))
                                  .map((c) => (
                                    <span key={c.name} title={c.name} className="h-2.5 w-2.5 flex-none self-center rounded-sm" style={{ background: c.color }} />
                                  ))}
                                <span className="flex-none text-[12.5px] text-muted">{shortDate(m.date)}</span>
                              </div>
                              {(() => {
                                const st = teamStatus(m.key, m.answered);
                                if (!st) return null;
                                const tone = st.tone === "done" ? "bg-[#E4F0E6] text-[#2C6B3A]" : st.tone === "busy" ? "bg-[#DDE7F3] text-[#2F5B8A]" : "bg-orange-soft text-orange-text";
                                return <span className={`order-last w-fit rounded-[5px] px-1.5 text-[11.5px] font-semibold leading-[18px] ${tone}`}>{st.text}</span>;
                              })()}
                              <div className="flex items-center gap-2">
                                <span className={`flex-1 truncate text-[13px] text-muted ${prefs.preview === "off" ? "invisible h-0" : ""}`}>{m.snippet}</span>
                                <button
                                  aria-label="Delete"
                                  title="Delete"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    act("trash", [m.uid]);
                                  }}
                                  className="flex-none text-muted opacity-0 focus-visible:opacity-100 group-hover:opacity-100"
                                >
                                  <Trash size={15} />
                                </button>
                                <button
                                  aria-label={m.flagged ? "Unstar" : "Star"}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    act(m.flagged ? "unflag" : "flag", [m.uid]);
                                  }}
                                  className={`flex-none ${m.flagged ? "text-[#C7913D]" : "text-line-strong opacity-0 group-hover:opacity-100"}`}
                                >
                                  <Star size={15} filled={m.flagged} />
                                </button>
                                <button
                                  aria-label={m.pinned ? "Unpin" : "Pin"}
                                  title={m.pinned ? "Unpin" : "Pin to the top"}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    pin(!m.pinned, [m.uid]);
                                  }}
                                  className={`flex-none ${m.pinned ? "text-orange" : "text-muted opacity-0 focus-visible:opacity-100 group-hover:opacity-100"}`}
                                >
                                  <Pushpin size={15} filled={m.pinned} />
                                </button>
                              </div>
                            </div>
                          </div>
                          {open &&
                            (m.members ?? []).map((x) => (
                              <button
                                key={x.uid}
                                onClick={() => open_(x.uid)}
                                className={`flex w-full items-baseline gap-2 border-t border-line-faint py-2 pl-[70px] pr-3.5 text-left text-[13px] hover:bg-paper ${x.uid === selected ? "bg-[#FBF3EE]" : ""}`}
                              >
                                <span className={`w-[120px] flex-none truncate ${x.seen ? "" : "font-semibold"}`}>{displayName(x.from[0])}</span>
                                <span className="flex-1 truncate text-muted">{x.snippet}</span>
                                <span className="flex-none text-xs text-muted">{shortDate(x.date)}</span>
                              </button>
                            ))}
                        </div>
                      );
                    })}
                </div>
              );
            })}
            {pages > 1 && (
              <div className="flex items-center justify-between border-t border-line-faint px-4 py-3 text-[12.5px] text-muted">
                <button disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded-lg border border-line-strong px-3 py-1.5 font-medium text-ink disabled:opacity-40">
                  Newer
                </button>
                <span>
                  Page {page} of {pages}
                </span>
                <button disabled={page >= pages} onClick={() => setPage(page + 1)} className="rounded-lg border border-line-strong px-3 py-1.5 font-medium text-ink disabled:opacity-40">
                  Older
                </button>
              </div>
            )}
          </div>
          {tabStrip && <div className="flex-none border-t border-line md:hidden">{tabStrip}</div>}
        </section>

        {/* Reading pane */}
        <main className={`min-w-0 flex-1 flex-col ${selected || activeDraft !== null ? "flex" : "hidden md:flex"}`}>
          {drafts.map((d) => (
            <Composer
              key={d.id}
              initial={d.draft}
              active={activeDraft === d.id}
              me={email}
              fromOptions={fromOptions}
              signatures={signatures}
              pool={prefs.suggestRecent ? people : people.filter((x) => x.source !== "recent")}
              onOpenSignatures={() => setSettingsPage("signatures")}
              ribbonSlot={ribbonSlot}
              ribbonTab={shownTab}
              ribbonMode={ribbonMode}
              register={(fn) => closers.current.set(d.id, fn)}
              onSubject={(subject) => setDrafts((ds) => (ds.some((x) => x.id === d.id && x.subject !== subject) ? ds.map((x) => (x.id === d.id ? { ...x, subject } : x)) : ds))}
              onSaved={(uid) => {
                setDrafts((ds) => ds.map((x) => (x.id === d.id ? { ...x, savedUid: uid } : x)));
                if (role === "drafts") loadList({ quiet: true });
              }}
              onClose={(saved) => {
                closeComposer(d.id);
                if (saved) flash("Saved to Drafts");
              }}
              onDone={(mode) => {
                closeComposer(d.id);
                flash(mode === "send" ? "Sent" : "Discarded");
                loadFolders();
                if (role === "sent" || role === "drafts") loadList({ quiet: true });
              }}
            />
          ))}
          <div className={`min-h-0 flex-1 flex-col ${activeDraft === null ? "flex" : "hidden"}`}>
          <Reader
            message={message}
            thread={thread}
            loading={messageLoading}
            role={role}
            folders={folders}
            onBack={() => {
              setSelected(null);
              setMessage(null);
            }}
            onAction={(a, target) => message && act(a, [message.uid], target)}
            onCompose={compose}
            shared={sharedBox ? { name: sharedBox.name, address: sharedBox.address, canSend } : null}
            othersReplying={othersReplying.map((r) => ({ name: r.name, since: r.started_at || "" }))}
            sendQuery={sharedBox && canSend ? `?mbox=${encodeURIComponent(sharedBox.address)}` : ""}
            threadKey={selectedKey}
            onReplying={() => {
              if (sharedBox && canSend && selectedKey)
                api(`/api/presence?mbox=${encodeURIComponent(sharedBox.address)}`, { method: "POST", body: JSON.stringify({ thread: selectedKey, state: "start" }) }).catch(() => null);
            }}
            onSent={() => {
              flash("Sent");
              loadFolders();
            }}
            onError={(t) => flash(t, "error")}
          />
          </div>
          {tabStrip}
        </main>
      </div>

      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-xl px-4 py-2.5 text-[13.5px] font-medium shadow-lg ${toast.tone === "ok" ? "bg-ink text-white" : "bg-orange-text text-white"}`}
        >
          {toast.text}
          {toast.undo && (
            <button
              className="ml-3 font-semibold text-[#FFB08F] hover:underline"
              onClick={() => {
                const undo = toast.undo;
                setToast(null);
                undo?.();
              }}
            >
              Undo
            </button>
          )}
        </div>
      )}
      {rowMenu && rowMenuView(rowMenu)}
      {settingsPage && (
        <SettingsModal
          email={email}
          page={settingsPage}
          onPage={setSettingsPage}
          onClose={() => setSettingsPage(null)}
          onSignatures={setSignatures}
          shared={shared}
          folders={folders.map((f) => ({ path: f.path, name: f.name, role: f.role }))}
        />
      )}
    </Shell>
  );

  /** The right-click menu on a row (MTD-138). */
  function rowMenuView({ rect, row, uids, move }: RowMenu) {
    const picked = rows.filter((r) => uids.includes(r.uid));
    const read = picked.length > 0 && picked.every((r) => r.seen);
    const starred = picked.length > 0 && picked.every((r) => r.flagged);
    const pinned = pinnedAll(uids);
    const one = uids.length === 1 && role !== "drafts" && canSend;
    const item = (icon: React.ReactNode, label: string, run: () => void, hint?: string, stay = false) => (
      <button
        key={label}
        role="menuitem"
        className={menuItem}
        onClick={() => {
          if (!stay) setRowMenu(null);
          run();
        }}
      >
        <span className="flex flex-none text-ink-soft">{icon}</span>
        <span className="min-w-0 flex-1 truncate">{label}</span>
        {hint && <span className="flex-none text-xs text-muted">{hint}</span>}
      </button>
    );
    return (
      <PopMenu anchor={rect} onClose={closeRowMenu} label={move ? "Move to folder" : "Email actions"} width={220}>
        {move ? (
          moveTargets.map((f) => <div key={f.path}>{item(<RoleIcon role={f.role} />, f.name, () => act("move", uids, f.path))}</div>)
        ) : (
          <>
            {one && item(<Reply size={16} />, "Reply", () => answer(row, false))}
            {one && item(<Forward size={16} />, "Forward", () => answer(row, true))}
            {item(<EnvelopeOpen size={16} />, read ? "Mark as unread" : "Mark as read", () => act(read ? "unread" : "read", uids))}
            {item(<Star size={16} filled={starred} />, starred ? "Unstar" : "Star", () => act(starred ? "unflag" : "flag", uids))}
            {item(<Pushpin size={16} filled={pinned} />, pinned ? "Unpin" : "Pin", () => pin(!pinned, uids), "Alt+P")}
            {item(<FolderIcon size={16} />, "Move to", () => setRowMenu({ rect, row, uids, move: true }), undefined, true)}
            {item(<Trash size={16} />, role === "trash" ? "Delete for good" : "Delete", () => act("trash", uids))}
          </>
        )}
      </PopMenu>
    );
  }

  /** Reply to or forward a row from its right-click menu, without opening it first. */
  async function answer(row: MessageRow, fwd: boolean) {
    try {
      const m = await api<FullMessage>(box(`/api/messages/${row.uid}?folder=${encodeURIComponent(folder)}`));
      if (mbox) m.attachments = m.attachments.map((a) => ({ ...a, url: `${a.url}&mbox=${encodeURIComponent(mbox)}` }));
      const d = fwd ? forwardDraft(m) : replyDraft(m, email, false);
      openComposer(sharedBox ? { ...d, from: sharedBox.address, threadKey: d.replyToUid ? row.key : undefined } : d);
    } catch (e) {
      flash((e as Error).message, "error");
    }
  }

  function latestFromOthers(): FullMessage {
    const msgs = thread.length ? thread : message ? [message] : [];
    return msgs.find((x) => !x.from.some((a) => a.address.toLowerCase() === email.toLowerCase())) || (message as FullMessage);
  }

  async function openDraft(uid: number) {
    // Already open in a tab: bring that tab to the front instead of opening it twice.
    const have = drafts.find((d) => d.savedUid === uid);
    if (have) return setActiveDraft(have.id);
    try {
      const m = await api<FullMessage>(box(`/api/messages/${uid}?folder=${encodeURIComponent(folder)}`));
      openComposer({
        from: sharedBox && canSend ? sharedBox.address : undefined,
        to: m.to.map((a) => a.address).join(", "),
        cc: m.cc.map((a) => a.address).join(", "),
        subject: m.subject === "(no subject)" ? "" : m.subject,
        text: m.text,
        // A plain text draft opens from its text, so its empty lines are kept.
        html: m.html && !m.plainDraft ? unwrapSent(m.html) : undefined,
        importance: m.importance,
        plain: m.plainDraft,
        draftUid: uid,
        // The draft's attachments come back too (copied on the server, MTD-137).
        attachments: m.attachments.length ? m.attachments : undefined,
        inReplyTo: undefined,
      });
    } catch (e) {
      flash((e as Error).message, "error");
    }
  }
}

function ListSkeleton() {
  return (
    <div aria-hidden="true">
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="flex gap-3 border-t border-line-faint px-4 py-[13px]">
          <div className="h-[38px] w-[38px] flex-none animate-pulse rounded-full bg-sand" />
          <div className="flex flex-1 flex-col gap-2 pt-1">
            <div className="h-3 w-2/5 animate-pulse rounded bg-sand" />
            <div className="h-3 w-4/5 animate-pulse rounded bg-sand" />
            <div className="h-3 w-3/5 animate-pulse rounded bg-line-faint" />
          </div>
        </div>
      ))}
    </div>
  );
}
