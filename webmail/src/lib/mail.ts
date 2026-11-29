import sanitizeHtml from "sanitize-html";

export type Role = "inbox" | "sent" | "drafts" | "trash" | "junk" | "archive" | "flagged" | "other";

const SPECIAL: Record<string, Role> = {
  "\\Sent": "sent",
  "\\Drafts": "drafts",
  "\\Trash": "trash",
  "\\Junk": "junk",
  "\\Archive": "archive",
  "\\Flagged": "flagged",
};

const BY_NAME: Record<string, Role> = {
  inbox: "inbox",
  sent: "sent",
  "sent items": "sent",
  "sent messages": "sent",
  drafts: "drafts",
  trash: "trash",
  "deleted items": "trash",
  junk: "junk",
  spam: "junk",
  archive: "archive",
};

export function folderRole(path: string, specialUse?: string): Role {
  if (path.toUpperCase() === "INBOX") return "inbox";
  if (specialUse && SPECIAL[specialUse]) return SPECIAL[specialUse];
  return BY_NAME[path.toLowerCase()] ?? "other";
}

export const ROLE_ORDER: Role[] = ["inbox", "flagged", "sent", "drafts", "archive", "junk", "trash", "other"];

export const ROLE_LABEL: Record<Role, string> = {
  inbox: "Inbox",
  flagged: "Starred",
  sent: "Sent",
  drafts: "Drafts",
  archive: "Archive",
  junk: "Spam",
  trash: "Trash",
  other: "",
};

const QUOTE_CLASSES = ["mt-quote", "gmail_quote", "gmail_quote_container", "gmail_attr", "moz-cite-prefix", "yahoo_quoted"];
const QUOTE_IDS = new Set(["divRplyFwdMsg", "appendonsend", "stopSpelling"]);

/** Keeps an element's id only when it is one of Outlook's reply markers. */
function keepQuoteId(tagName: string, attribs: Record<string, string>) {
  const { id, ...rest } = attribs;
  return { tagName, attribs: id && QUOTE_IDS.has(id) ? { ...rest, id } : rest };
}

/** Cleans an email's HTML so it is safe to show inside the app. */
export function cleanHtml(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: sanitizeHtml.defaults.allowedTags.concat([
      "img", "h1", "h2", "span", "font", "center", "u", "s", "del", "ins", "hr", "table", "thead", "tbody", "tfoot", "tr", "td", "th", "colgroup", "col",
    ]),
    allowedAttributes: {
      "*": ["style", "align", "valign", "width", "height", "bgcolor", "color", "dir", "title"],
      a: ["href", "name", "target", "rel"],
      img: ["src", "alt", "width", "height", "style"],
      td: ["colspan", "rowspan", "style", "align", "valign", "width", "bgcolor"],
      th: ["colspan", "rowspan", "style", "align", "valign", "width", "bgcolor"],
      table: ["border", "cellpadding", "cellspacing", "width", "style", "align", "bgcolor"],
      font: ["color", "face", "size"],
      div: ["id"],
      hr: ["id"],
    },
    // Only the markers that tell the reader where quoted history starts.
    allowedClasses: { "*": QUOTE_CLASSES },
    allowedSchemes: ["http", "https", "mailto", "cid", "data"],
    allowedSchemesByTag: { img: ["http", "https", "cid", "data"] },
    transformTags: {
      div: keepQuoteId,
      hr: keepQuoteId,
      a: (tagName, attribs) => ({
        tagName,
        attribs: { ...attribs, target: "_blank", rel: "noopener noreferrer nofollow" },
      }),
    },
  });
}

/** Cleans the HTML written in the composer before it is sent: formatting only, nothing that runs or loads. */
export function cleanOutgoing(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: ["div", "p", "br", "span", "font", "b", "strong", "i", "em", "u", "s", "strike", "del", "ul", "ol", "li", "blockquote", "a", "h1", "h2", "h3", "pre"],
    allowedAttributes: { "*": ["style", "align", "dir"], a: ["href"], font: ["color", "face", "size"] },
    allowedStyles: {
      "*": {
        color: [/^[#a-z0-9(), .%]+$/i],
        "background-color": [/^[#a-z0-9(), .%]+$/i],
        "font-family": [/^[a-z0-9 ,"'-]+$/i],
        "font-size": [/^[a-z0-9.%-]+$/i],
        "font-weight": [/^[a-z0-9]+$/i],
        "font-style": [/^[a-z]+$/i],
        "text-decoration": [/^[a-z -]+$/i],
        "text-decoration-line": [/^[a-z -]+$/i],
        "text-align": [/^(left|right|center|justify)$/],
        margin: [/^[0-9a-z. ]+$/i],
        "margin-left": [/^[0-9a-z.]+$/i],
        "padding-left": [/^[0-9a-z.]+$/i],
        "border-left": [/^[0-9a-z#. ]+$/i],
      },
    },
    allowedSchemes: ["http", "https", "mailto"],
    transformTags: { a: (tagName, attribs) => ({ tagName, attribs: { href: attribs.href || "" } }) },
  });
}

/** Turns plain text into simple, safe HTML paragraphs. */
export function textToHtml(text: string): string {
  const esc = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const linked = esc.replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener noreferrer nofollow">$1</a>');
  const paras = (t: string) =>
    t.split(/\n{2,}/).map((x) => x.trim()).filter(Boolean).map((x) => `<p>${x.replace(/\n/g, "<br>")}</p>`).join("");
  // Quoted history ("> " lines, with the "On ... wrote:" line before them) becomes
  // a blockquote, so the reader can fold it away like Outlook's "...".
  const lines = linked.split("\n");
  let out = "";
  let buf: string[] = [];
  for (let i = 0; i < lines.length; ) {
    if (/^&gt;/.test(lines[i])) {
      let head = "";
      while (buf.length && !buf[buf.length - 1].trim()) buf.pop();
      if (buf.length && /wrote:\s*$/i.test(buf[buf.length - 1])) head = buf.pop() as string;
      out += paras(buf.join("\n"));
      buf = [];
      const q: string[] = [];
      while (i < lines.length && /^&gt;/.test(lines[i])) q.push(lines[i++].replace(/^&gt; ?/, ""));
      out += `<div class="mt-quote">${head ? `<p>${head}</p>` : ""}<blockquote>${textToHtmlInner(q.join("\n"))}</blockquote></div>`;
    } else {
      buf.push(lines[i++]);
    }
  }
  return out + paras(buf.join("\n"));
}

/** Nested quote levels: the "&gt;" escapes are already in place, so only paragraphs and deeper quotes remain. */
function textToHtmlInner(t: string): string {
  if (!/(^|\n)&gt;/.test(t)) return t.split(/\n{2,}/).map((x) => `<p>${x.replace(/\n/g, "<br>")}</p>`).join("");
  const lines = t.split("\n");
  let out = "";
  let buf: string[] = [];
  for (let i = 0; i < lines.length; ) {
    if (/^&gt;/.test(lines[i])) {
      if (buf.length) out += `<p>${buf.join("<br>")}</p>`;
      buf = [];
      const q: string[] = [];
      while (i < lines.length && /^&gt;/.test(lines[i])) q.push(lines[i++].replace(/^&gt; ?/, ""));
      out += `<blockquote>${textToHtmlInner(q.join("\n"))}</blockquote>`;
    } else buf.push(lines[i++]);
  }
  return out + (buf.length ? `<p>${buf.join("<br>")}</p>` : "");
}

/** Removes "Re:", "Fwd:" and the like, so replies group with their thread. */
export function baseSubject(s: string): string {
  let out = (s || "").trim();
  for (;;) {
    const next = out.replace(/^(re|fw|fwd|aw|sv|antw)\s*(\[\d+\])?\s*:\s*/i, "").trim();
    if (next === out) return out;
    out = next;
  }
}

export function snippetOf(text: string, max = 140): string {
  return (text || "").replace(/\s+/g, " ").trim().slice(0, max);
}
