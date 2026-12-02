"use client";
import { useEffect, useSyncExternalStore } from "react";
import { DEFAULT_PREFS, cleanPrefs, type Prefs } from "./prefdefs";
import { api, setDatePrefs } from "./client";

// One shared store for the person's settings: read from this browser at once, then from the server,
// so they follow the person to every browser. Changes save to both.
// The browser copy is kept per account (several accounts can be signed in on one browser, MTD-134),
// so one account's settings never show in, or get saved into, another account.
const KEY = "mt.prefs";
const WHO = "mt.prefs.who";
let state: Prefs = DEFAULT_PREFS;
let loaded = false;
let who = "";
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function apply(p: Prefs) {
  state = p;
  setDatePrefs({ timeZone: p.timeZone, dateFormat: p.dateFormat, timeFormat: p.timeFormat });
  emit();
}

const keyOf = (email: string) => `${KEY}:${email.toLowerCase()}`;

function readLocal(email: string): Prefs | null {
  try {
    const raw = localStorage.getItem(keyOf(email));
    return raw ? cleanPrefs(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

function writeLocal(p: Prefs) {
  if (!who) return;
  try {
    localStorage.setItem(keyOf(who), JSON.stringify(p));
    localStorage.setItem(WHO, who);
    // The old shared copy (before 0.11.3) belonged to whichever account saved last: drop it.
    localStorage.removeItem(KEY);
  } catch {
    /* storage can be blocked; the server copy still holds */
  }
}

let saveTimer: ReturnType<typeof setTimeout> | undefined;
let onError: ((m: string) => void) | undefined;

export function loadPrefs() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  // Paint at once with the last account's copy; the server answer below says whose page this is.
  let last = "";
  try {
    last = localStorage.getItem(WHO) || "";
  } catch {
    /* blocked storage */
  }
  const early = last ? readLocal(last) : null;
  if (early) apply(early);
  api<{ prefs: Prefs; email?: string; saved?: boolean }>("/api/prefs")
    .then((r) => {
      who = (r.email || "").toLowerCase();
      const local = who ? readLocal(who) : null;
      if (r.saved === false && local) {
        // This account's own browser copy, not yet on the server: keep it and save it there.
        apply(local);
        savePrefs({});
      } else {
        apply(r.prefs);
        writeLocal(r.prefs);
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
