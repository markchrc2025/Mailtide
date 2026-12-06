// Pure helpers for attachments in the composer (MTD-137). No React, no imports, so tests can load it.

export const MAX_TOTAL = 25 * 1024 * 1024;

export type AttachStatus = "uploading" | "done" | "failed";
export type Attached = { key: string; filename: string; size: number; status: AttachStatus; progress: number };

export function mb(n: number): string {
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

/** Room used by files that are attached or still uploading (failed ones do not count). */
export const usedBytes = (files: Pick<Attached, "size" | "status">[]) => files.filter((f) => f.status !== "failed").reduce((s, f) => s + f.size, 0);

/**
 * Splits newly picked files into those that fit and those that do not, in order. Returns the
 * message for the first refused one, naming it and the room left, as in the mockup.
 */
export function fitFiles<T extends { name: string; size: number }>(picked: T[], used: number, max = MAX_TOTAL): { take: T[]; refused: T[]; message: string } {
  const take: T[] = [];
  const refused: T[] = [];
  let left = max - used;
  for (const f of picked) {
    if (f.size <= left) {
      take.push(f);
      left -= f.size;
    } else refused.push(f);
  }
  const first = refused[0];
  const message = first
    ? `"${first.name}" (${mb(first.size)}) was not added: attachments can be up to 25 MB in total, and ${mb(Math.max(0, left))} is left.${refused.length > 1 ? ` ${refused.length - 1} more file${refused.length > 2 ? "s were" : " was"} not added either.` : ""}`
    : "";
  return { take, refused, message };
}

/** The line under a file's name. */
export function statusLine(f: Pick<Attached, "status" | "progress" | "size">, error?: string): string {
  if (f.status === "done") return `Attached · ${mb(f.size)}`;
  if (f.status === "failed") return error || "Upload stopped. Check your connection.";
  return `Uploading ${Math.floor(f.progress * 100)}% · ${mb(f.size)}`;
}

/** Where the composer is with its files: can it send now, must it wait, or is something broken. */
export function sendGate(files: Pick<Attached, "status">[]): "ready" | "wait" | "failed" {
  if (files.some((f) => f.status === "failed")) return "failed";
  if (files.some((f) => f.status === "uploading")) return "wait";
  return "ready";
}

/** The uid, folder and shared mailbox of an attachment link like /api/messages/12/attachments/0?folder=INBOX&mbox=x. */
export function parseAttachmentUrl(url: string): { uid: number; index: number; folder: string; mbox: string } | null {
  const m = url.match(/\/api\/messages\/(\d+)\/attachments\/(\d+)(?:\?(.*))?$/);
  if (!m) return null;
  const q = new URLSearchParams(m[3] || "");
  return { uid: Number(m[1]), index: Number(m[2]), folder: q.get("folder") || "INBOX", mbox: q.get("mbox") || "" };
}

/** True when a drag carries files (not text or a link dragged inside the page). */
export const dragHasFiles = (types: readonly string[] | DOMStringList | undefined | null) => !!types && Array.from(types as ArrayLike<string>).includes("Files");
