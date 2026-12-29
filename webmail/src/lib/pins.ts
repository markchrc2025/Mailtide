/**
 * Pinned emails (MTD-138). A pin is an IMAP keyword on the email itself, so it follows
 * the person to every browser and stays with the email when it moves to another folder.
 */
export const PIN_KEYWORD = "$Pinned";

/** More pins than this in one folder stay in their normal place in the list. */
export const MAX_PINS = 100;

/**
 * Splits a folder (uids newest first) for the list: pinned emails go on top of page 1,
 * and every page shows the rest, so a pinned email never appears twice.
 */
export function splitPins(uids: number[], pinned: number[], max = MAX_PINS): { pins: number[]; rest: number[] } {
  const want = new Set(pinned);
  const pins = uids.filter((u) => want.has(u)).slice(0, max);
  const top = new Set(pins);
  return { pins, rest: uids.filter((u) => !top.has(u)) };
}

/** Pinned rows first; both parts keep their order. */
export function pinnedFirst<T extends { pinned?: boolean }>(rows: T[]): T[] {
  return [...rows.filter((r) => r.pinned), ...rows.filter((r) => !r.pinned)];
}

/** Pages in a folder: the pinned group is extra on page 1 and takes no room from the rest. */
export const pageCount = (total: number, pinned: number, size: number) => Math.max(1, Math.ceil(Math.max(0, total - pinned) / size));
