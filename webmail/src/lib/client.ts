// Browser-side helpers: API calls and display formatting.
import { formatDay, type Prefs } from "./prefdefs.ts";

export type Address = { name: string; address: string };
export type Folder = { path: string; name: string; role: string; unseen: number; total: number };
export type MessageRow = {
  uid: number;
  subject: string;
  from: Address[];
  to: Address[];
  date: string;
  seen: boolean;
  cats?: string[];
  flagged: boolean;
  pinned?: boolean;
  answered: boolean;
  attachments: boolean;
  snippet: string;
  /** Every email in this conversation row (newest first) and how many. */
  uids?: number[];
  count?: number;
  key?: string;
  members?: { uid: number; from: Address[]; date: string; seen: boolean; snippet: string; subject: string }[];
};
export type Attachment = { index: number; filename: string; contentType: string; size: number; url: string };
export type FullMessage = {
  uid: number;
  folder: string;
  subject: string;
  from: Address[];
  to: Address[];
  cc: Address[];
  replyTo: Address[];
  /** Only on emails this mailbox sent. */
  bcc?: Address[];
  /** Delivered-To headers, newest first. */
  deliveredTo?: string[];
  date: string;
  messageId: string | null;
  inReplyTo?: string | null;
  references: string[];
  flagged: boolean;
  importance?: "normal" | "high" | "low";
  /** A draft that was being written as plain text. */
  plainDraft?: boolean;
  unread?: boolean;
  html: string;
  text: string;
  attachments: Attachment[];
};

export type Thread = { subject: string; opened: { uid: number; folder: string }; messages: FullMessage[] };

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function api<T>(path: string, init?: RequestInit & { body?: string }): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && typeof window !== "undefined" && !path.includes("/auth/")) {
    window.location.href = "/login?expired=1";
  }
  if (!res.ok) throw new ApiError((data as { error?: string }).error || "Something went wrong.", res.status);
  return data as T;
}

export function displayName(a?: Address): string {
  if (!a) return "Unknown";
  return a.name || a.address.split("@")[0] || a.address;
}

export function initials(a?: Address): string {
  const n = displayName(a).replace(/["']/g, "").trim();
  const parts = n.split(/[\s._-]+/).filter(Boolean);
  const s = (parts[0]?.[0] || "?") + (parts.length > 1 ? parts[parts.length - 1][0] : parts[0]?.[1] || "");
  return s.toUpperCase();
}

// Soft avatar colours taken from the Sentire product palette.
const AVATARS: Array<[string, string]> = [
  ["#E9DCEF", "#5E3E86"],
  ["#DCE7F4", "#2F5585"],
  ["#F2E6CF", "#7A5719"],
  ["#DCEFE4", "#2E6A4E"],
  ["#F4E0D6", "#A3431D"],
  ["#E9E3DB", "#5A5048"],
];
export function avatarColors(seed: string): [string, string] {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATARS[h % AVATARS.length];
}

// Date and time shown the way the person chose in Settings, General, Language and time.
let DP: Pick<Prefs, "timeZone" | "dateFormat" | "timeFormat"> = { timeZone: "Asia/Manila", dateFormat: "mdy", timeFormat: "12" };
export function setDatePrefs(p: typeof DP) {
  DP = p;
}
function partsOf(d: Date) {
  const f = new Intl.DateTimeFormat("en-US", { timeZone: DP.timeZone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(d);
  const g = (t: string) => Number(f.find((x) => x.type === t)?.value);
  return { y: g("year"), m: g("month"), d: g("day") };
}
function clock(d: Date) {
  return d.toLocaleTimeString("en-PH", { timeZone: DP.timeZone, hour: "numeric", minute: "2-digit", hour12: DP.timeFormat === "12" });
}
/** 24-hour clock chosen in Settings, General, Language and time. */
export const is24h = () => DP.timeFormat === "24";
/** A time of day as the person chose: 1:05 PM or 13:05. */
export function timeOfDay(d: Date): string {
  return d.toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit", hour12: !is24h() });
}
/** An hour on its own: 1 PM or 13:00. */
export function hourOnly(h: number): string {
  if (is24h()) return `${String(h).padStart(2, "0")}:00`;
  return h === 0 ? "12 AM" : h < 12 ? `${h} AM` : h === 12 ? "12 PM" : `${h - 12} PM`;
}

export function shortDate(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  const now = new Date();
  const key = (x: Date) => formatDay(partsOf(x), "ymd");
  if (key(d) === key(now)) return clock(d);
  const yest = new Date(now.getTime() - 86400000);
  if (key(d) === key(yest)) return "Yesterday";
  const days = (now.getTime() - d.getTime()) / 86400000;
  if (days < 6) return d.toLocaleDateString("en-PH", { timeZone: DP.timeZone, weekday: "short" });
  const p = partsOf(d);
  if (p.y === partsOf(now).y && DP.dateFormat !== "ymd") return d.toLocaleDateString("en-PH", { timeZone: DP.timeZone, day: "numeric", month: "short" });
  return formatDay(p, DP.dateFormat);
}

export function longDate(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  return `${formatDay(partsOf(d), DP.dateFormat)}, ${clock(d)}`;
}

/** The full date in the details: "Wednesday, 2 December 2026, 2:05 AM" in the chosen time zone and clock. */
export function fullDate(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  const day = d.toLocaleDateString("en-GB", { timeZone: DP.timeZone, weekday: "long", day: "numeric", month: "long", year: "numeric" });
  return `${day}, ${clock(d)}`;
}

export function fileSize(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(1)} GB`;
}

export function splitAddresses(s: string): string[] {
  return s
    .split(/[,;\n]/)
    .map((x) => x.trim())
    .map((x) => (x.match(/<([^>]+)>/)?.[1] ?? x).trim())
    .filter(Boolean);
}

export function formatAddress(a: Address): string {
  return a.name ? `${a.name} <${a.address}>` : a.address;
}

export function quoteText(m: FullMessage): string {
  const who = m.from[0] ? formatAddress(m.from[0]) : "someone";
  const body = (m.text || "").trim().split("\n").map((l) => `> ${l}`).join("\n");
  return `\n\nOn ${longDate(m.date)}, ${who} wrote:\n${body}`;
}

export function prefixSubject(prefix: "Re" | "Fwd", s: string): string {
  const re = new RegExp(`^${prefix}:`, "i");
  return re.test(s.trim()) ? s : `${prefix}: ${s}`;
}

/** Outlook-style date groups for the message list. */
export function dateGroup(iso: string, now = new Date()): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "Older";
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 86400000);
  if (diff <= 0) return "Today";
  if (diff === 1) return "Yesterday";
  const dow = (now.getDay() + 6) % 7; // Monday = 0
  if (diff <= dow) return "This week";
  if (diff <= dow + 7) return "Last week";
  if (d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth()) return "Earlier this month";
  if (d.getFullYear() === now.getFullYear()) return d.toLocaleString("en", { month: "long" });
  return "Older";
}
