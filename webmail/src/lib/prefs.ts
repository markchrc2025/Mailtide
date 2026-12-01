"use client";
import { useEffect, useSyncExternalStore } from "react";
import { DEFAULT_PREFS, cleanPrefs, type Prefs } from "./prefdefs";
import { api, setDatePrefs } from "./client";

// One shared store for the person's settings: read from this browser at once, then from the server,
// so they follow the person to every browser. Changes save to both.
const KEY = "mt.prefs";
let state: Prefs = DEFAULT_PREFS;
let loaded = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function apply(p: Prefs) {
  state = p;
  setDatePrefs({ timeZone: p.timeZone, dateFormat: p.dateFormat, timeFormat: p.timeFormat });
  emit();
}

function readLocal(): Prefs {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return cleanPrefs(JSON.parse(raw));
    // Settings saved before the Settings window existed.
    const p = { ...DEFAULT_PREFS };
    if (localStorage.getItem("mt.grouping") === "0") p.conversations = false;
    if (localStorage.getItem("mt.ribbon") === "simplified") p.ribbon = "line";
    return p;
  } catch {
    return DEFAULT_PREFS;
  }
}

function writeLocal(p: Prefs) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* storage can be blocked; the server copy still holds */
  }
}

let saveTimer: ReturnType<typeof setTimeout> | undefined;
let onError: ((m: string) => void) | undefined;

export function loadPrefs() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  apply(readLocal());
  api<{ prefs: Prefs }>("/api/prefs")
    .then((r) => {
      const local = localStorage.getItem(KEY);
      // First time on the server: keep what this browser had and save it there.
      if (!local || JSON.stringify(r.prefs) !== JSON.stringify(DEFAULT_PREFS)) {
        apply(r.prefs);
        writeLocal(r.prefs);
      } else {
        savePrefs({});
      }
    })
    .catch(() => null);
}

export function savePrefs(change: Partial<Prefs>) {
  const next = cleanPrefs({ ...state, ...change });
  apply(next);
  writeLocal(next);
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    api("/api/prefs", { method: "PUT", body: JSON.stringify({ prefs: next }) }).catch((e) => onError?.((e as Error).message));
  }, 400);
}

export function onPrefsError(fn: (m: string) => void) {
  onError = fn;
}

export function usePrefs(): [Prefs, (c: Partial<Prefs>) => void] {
  useEffect(loadPrefs, []);
  const p = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
    () => DEFAULT_PREFS,
  );
  return [p, savePrefs];
}
