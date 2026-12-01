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
  favorites: boolean;
  weekStart: 0 | 1;
  calendarView: "auto" | "day" | "workweek" | "week" | "month";
};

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
  favorites: true,
  weekStart: 0,
  calendarView: "auto",
};

const ONE_OF: { [K in keyof Prefs]?: readonly Prefs[K][] } = {
  dateFormat: ["mdy", "dmy", "ymd", "mon"],
  timeFormat: ["12", "24"],
  ribbon: ["tall", "line"],
  preview: ["off", "1"],
  weekStart: [0, 1],
  calendarView: ["auto", "day", "workweek", "week", "month"],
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
    const allowed = ONE_OF[k] as readonly unknown[] | undefined;
    if (allowed && !allowed.includes(v)) continue;
    if (k === "timeZone" && !validZone(v as string)) continue;
    out[k] = v;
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
