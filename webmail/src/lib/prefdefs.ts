// Per-person settings (Settings window, MTD-124). Free of imports so the test runner can load it.
export type Prefs = {
  timeZone: string;
  dateFormat: "mdy" | "dmy" | "ymd" | "mon";
  timeFormat: "12" | "24";
  ribbon: "tall" | "line";
  shortcuts: boolean;
  conversations: boolean;
  dateHeaders: boolean;
  preview: "off" | "1";
  folderPaneOpen: boolean;
  pinnedOpen: boolean;
  favorites: boolean;
  weekStart: 0 | 1;
  calendarView: "auto" | "day" | "workweek" | "week" | "month";
  // Stage 2
  newMailAlert: "alert" | "browser" | "none";
  sound: boolean;
  suggestRecent: boolean;
  afterMove: "next" | "previous" | "list";
  threadOrder: "newest" | "oldest";
  alwaysBcc: boolean;
  warnAttach: boolean;
  undoSend: 0 | 5 | 10 | 20 | 30;
  markRead: "open" | "delay" | "never";
  emptyTrashOnSignOut: boolean;
  formatRules: FormatRule[];
  defaultReminder: number;
  workDays: number[];
  workStart: string;
  workEnd: string;
  nameOrder: "first" | "last";
  // Stage 4
  categories: Category[];
};

export type FormatRule = { field: "from" | "subject"; contains: string; color: string };
export type Category = { name: string; color: string };

/** The IMAP keyword a category is saved as on each email. */
export const catKey = (name: string) => `MT_${name.trim().replace(/[^A-Za-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 60) || "x"}`;

export const COLORS = ["#4a7bd0", "#4caf73", "#e8693a", "#8a63c9", "#d0453a", "#e0b43a", "#2b9aa0", "#7a6d66"] as const;

export const DEFAULT_PREFS: Prefs = {
  timeZone: "Asia/Manila",
  dateFormat: "mdy",
  timeFormat: "12",
  ribbon: "tall",
  shortcuts: true,
  conversations: true,
  dateHeaders: true,
  preview: "1",
  folderPaneOpen: true,
  pinnedOpen: true,
  favorites: true,
  weekStart: 0,
  calendarView: "auto",
  newMailAlert: "alert",
  sound: false,
  suggestRecent: true,
  afterMove: "list",
  threadOrder: "newest",
  alwaysBcc: false,
  warnAttach: true,
  undoSend: 0,
  markRead: "open",
  emptyTrashOnSignOut: false,
  formatRules: [],
  defaultReminder: 15,
  workDays: [1, 2, 3, 4, 5],
  workStart: "08:00",
  workEnd: "17:00",
  nameOrder: "first",
  categories: [
    { name: "Blue category", color: "#4a7bd0" },
    { name: "Green category", color: "#4caf73" },
    { name: "Orange category", color: "#e8693a" },
    { name: "Purple category", color: "#8a63c9" },
    { name: "Red category", color: "#d0453a" },
    { name: "Yellow category", color: "#e0b43a" },
  ],
};

const ONE_OF: { [K in keyof Prefs]?: readonly Prefs[K][] } = {
  dateFormat: ["mdy", "dmy", "ymd", "mon"],
  timeFormat: ["12", "24"],
  ribbon: ["tall", "line"],
  preview: ["off", "1"],
  weekStart: [0, 1],
  calendarView: ["auto", "day", "workweek", "week", "month"],
  newMailAlert: ["alert", "browser", "none"],
  afterMove: ["next", "previous", "list"],
  threadOrder: ["newest", "oldest"],
  undoSend: [0, 5, 10, 20, 30],
  markRead: ["open", "delay", "never"],
  nameOrder: ["first", "last"],
};

const HEX = /^#[0-9a-f]{6}$/i;
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
// Settings that hold lists or need more than a type check.
const CHECK: { [K in keyof Prefs]?: (v: unknown) => boolean } = {
  formatRules: (v) =>
    Array.isArray(v) &&
    v.length <= 30 &&
    v.every((r) => r && typeof r === "object" && ["from", "subject"].includes(r.field) && typeof r.contains === "string" && r.contains.trim().length > 0 && r.contains.length <= 100 && HEX.test(r.color)),
  categories: (v) => Array.isArray(v) && v.length <= 30 && v.every((c) => c && typeof c === "object" && typeof c.name === "string" && c.name.trim().length > 0 && c.name.length <= 40 && HEX.test(c.color)),
  workDays: (v) => Array.isArray(v) && v.length > 0 && v.length <= 7 && v.every((d) => Number.isInteger(d) && d >= 0 && d <= 6) && new Set(v).size === v.length,
  workStart: (v) => typeof v === "string" && HHMM.test(v),
  workEnd: (v) => typeof v === "string" && HHMM.test(v),
  defaultReminder: (v) => typeof v === "number" && [-1, 0, 5, 10, 15, 30, 60, 120, 1440].includes(v),
};

/** Keeps only known settings with valid values; anything else falls back to the default. */
export function cleanPrefs(raw: unknown, validZone: (z: string) => boolean = () => true): Prefs {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const out = { ...DEFAULT_PREFS } as Record<string, unknown>;
  for (const k of Object.keys(DEFAULT_PREFS) as (keyof Prefs)[]) {
    const v = o[k];
    if (v === undefined) continue;
    const def = DEFAULT_PREFS[k];
    if (typeof v !== typeof def) continue;
    const check = CHECK[k];
    if (check && !check(v)) continue;
    const allowed = ONE_OF[k] as readonly unknown[] | undefined;
    if (allowed && !allowed.includes(v)) continue;
    if (k === "timeZone" && !validZone(v as string)) continue;
    if (k === "formatRules") out[k] = (v as FormatRule[]).map(({ field, contains, color }) => ({ field, contains: contains.trim(), color }));
    else if (k === "categories") out[k] = (v as Category[]).map(({ name, color }) => ({ name: name.trim(), color }));
    else if (k === "workDays") out[k] = [...(v as number[])].sort();
    else out[k] = v;
  }
  return out as Prefs;
}

/** A date in the chosen format, for example 12/1/2026, 1/12/2026, 2026-12-01 or Dec 1, 2026. */
export function formatDay(parts: { y: number; m: number; d: number }, f: Prefs["dateFormat"]): string {
  const { y, m, d } = parts;
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  if (f === "dmy") return `${d}/${m}/${y}`;
  if (f === "ymd") return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  if (f === "mon") return `${MON[m - 1]} ${d}, ${y}`;
  return `${m}/${d}/${y}`;
}
