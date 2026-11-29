// Prints one email (or the one being written) from a clean page of its own.
import { escapeHtml } from "./compose";

/** bodyHtml must already be safe to show: the reader's cleaned HTML, or the composer's own content. */
export function printEmail(subject: string, rows: [string, string][], bodyHtml: string): boolean {
  const w = window.open("", "_blank", "width=820,height=900");
  if (!w) return false;
  const head = rows
    .filter(([, v]) => v)
    .map(([k, v]) => `<tr><th>${escapeHtml(k)}</th><td>${escapeHtml(v)}</td></tr>`)
    .join("");
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(subject || "(No subject)")}</title><style>
body{font-family:Arial,Helvetica,sans-serif;font-size:13.5px;line-height:1.5;color:#1d1a17;margin:28px}
h1{font-size:19px;margin:0 0 10px}table{border-collapse:collapse;margin-bottom:14px}th{text-align:left;padding:1px 14px 1px 0;color:#5e554c;font-weight:600;vertical-align:top}
td{padding:1px 0}hr{border:0;border-top:1px solid #d8cfc3;margin:0 0 16px}img{max-width:100%}blockquote{margin:0 0 0 2px;padding-left:10px;border-left:2px solid #d8cfc3}
</style></head><body><h1>${escapeHtml(subject || "(No subject)")}</h1><table>${head}</table><hr>${bodyHtml}</body></html>`);
  w.document.close();
  w.focus();
  // Give the new page a moment to lay out before the print box opens.
  w.setTimeout(() => w.print(), 250);
  return true;
}
