import { test } from "node:test";
import assert from "node:assert/strict";
import { bareAddress, defaultSignature, EMAIL_FONTS, defaultHighlight, fontNameOf, initialBodyHtml, isEmail, sizeLabelOf, unwrapSent, linesToHtml, mergeSuggestions, signatureHtml, splitTyped, suggest, type Suggestion } from "../src/lib/compose.ts";

const SIG = "Thank you,\n\nChristian R. Canlubo\nSentire Solutions";
const SHORT = "Thanks,\nChristian";

test("a new email opens with an empty line and the signature in its own block", () => {
  assert.equal(initialBodyHtml("", ""), "<div><br></div>");
  assert.equal(
    initialBodyHtml("", SHORT),
    '<div><br></div><div><br></div><div data-mt-sig="1"><div>Thanks,</div><div>Christian</div></div>',
  );
});

test("a reply puts the signature above the quoted original", () => {
  const html = initialBodyHtml("\n\nOn Sat, Nov 28, 2026, Ana <ana@example.com> wrote:\n> Hi\n> there", SHORT);
  assert.ok(html.indexOf("data-mt-sig") < html.indexOf("data-mt-quote"));
  assert.ok(html.includes("<div>On Sat, Nov 28, 2026, Ana &lt;ana@example.com&gt; wrote:</div><blockquote"));
  assert.ok(html.includes("<div>Hi</div><div>there</div></blockquote>"));
});

test("a forward keeps the forwarded block as written, under the signature", () => {
  const html = initialBodyHtml("\n\n---------- Forwarded message ----------\nFrom: a@b.co\n\nBody", SHORT);
  assert.ok(html.indexOf("data-mt-sig") < html.indexOf("Forwarded message"));
  assert.ok(html.includes("<div>From: a@b.co</div><div><br></div><div>Body</div>"));
  assert.ok(!html.includes("<blockquote"));
});

test("text the person wrote is escaped, never read as HTML", () => {
  assert.equal(linesToHtml('<b>x</b> & "y"'), "<div>&lt;b&gt;x&lt;/b&gt; &amp; &quot;y&quot;</div>");
  assert.ok(signatureHtml("<script>alert(1)</script>").includes("&lt;script&gt;"));
});

test("default signature follows the sender and the kind of email", () => {
  const data = {
    ready: true,
    signatures: [
      { id: 1, mailbox: "me@sentire.solutions", name: "Full", body: SIG },
      { id: 2, mailbox: "me@sentire.solutions", name: "Short", body: SHORT },
      { id: 3, mailbox: "support@sentire.solutions", name: "Team", body: "Sentire Support" },
    ],
    defaults: { "me@sentire.solutions": { forNew: 1, forReply: 2 }, "support@sentire.solutions": { forNew: 3, forReply: null } },
  };
  assert.equal(defaultSignature(data, "me@sentire.solutions", "new")?.id, 1);
  assert.equal(defaultSignature(data, "Me@Sentire.Solutions", "reply")?.id, 2);
  assert.equal(defaultSignature(data, "support@sentire.solutions", "reply"), null);
  assert.equal(defaultSignature(null, "me@sentire.solutions", "new"), null);
});

test("isEmail accepts real addresses and refuses slips", () => {
  assert.ok(isEmail("crcanlubo@sentire.solutions"));
  assert.ok(isEmail(" a.b+c@mail.example.com "));
  for (const bad of ["ccanlubo@", "@sentire.solutions", "no at sign", "a@b", "a b@c.com", "a@b.com, c@d.com"]) assert.ok(!isEmail(bad), bad);
});

test("bareAddress reads the address out of a display form", () => {
  assert.equal(bareAddress("Support <support@sentire.solutions>"), "support@sentire.solutions");
  assert.equal(bareAddress(" a@b.co "), "a@b.co");
});

const pool: Suggestion[] = mergeSuggestions([
  [{ name: "Maria Santos", address: "maria.santos@example.com", source: "contact" }],
  [
    { name: "Christian Canlubo", address: "CRCanlubo@sentire.solutions", source: "org" },
    { name: "Support", address: "support@sentire.solutions", source: "shared" },
  ],
  [
    { name: "", address: "maria.santos@example.com", source: "recent" },
    { name: "", address: "carlo@example.com", source: "recent" },
    { name: "", address: "not an address", source: "recent" },
  ],
]);

test("merging keeps one entry per address, lower-cased, with the best source", () => {
  assert.equal(pool.length, 4);
  assert.equal(pool.find((p) => p.address === "maria.santos@example.com")?.source, "contact");
  assert.ok(pool.some((p) => p.address === "crcanlubo@sentire.solutions"));
});

test("suggest matches the start of an address or of any name word", () => {
  assert.deepEqual(suggest(pool, "cr", []).map((s) => s.address), ["crcanlubo@sentire.solutions"]);
  assert.deepEqual(suggest(pool, "san", []).map((s) => s.address), ["maria.santos@example.com"]);
  assert.deepEqual(suggest(pool, "", []), []);
});

test("suggest forgives one missing letter, as in ccanlubo@ for crcanlubo@", () => {
  assert.equal(suggest(pool, "ccanlubo@sentire.solutions", [])[0]?.address, "crcanlubo@sentire.solutions");
});

test("suggest leaves out addresses already added", () => {
  assert.deepEqual(suggest(pool, "cr", ["CRCANLUBO@sentire.solutions"]), []);
});

test("suggest puts a contact ahead of an address only seen in sent mail", () => {
  const out = suggest(pool, "example", []).map((s) => s.address);
  assert.equal(out[0], "maria.santos@example.com");
  assert.ok(out.includes("carlo@example.com"));
});

test("splitTyped locks in finished addresses from a paste and keeps the rest", () => {
  assert.deepEqual(splitTyped("a@b.co; Ana <ana@example.com>, car"), { done: ["a@b.co", "ana@example.com"], rest: "car" });
  assert.deepEqual(splitTyped("still typing"), { done: [], rest: "still typing" });
});

test("a draft opened again loses the outer wrapper and nothing else", () => {
  assert.equal(unwrapSent('<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.55"><div>Hi</div><div><b>x</b></div></div>'), "<div>Hi</div><div><b>x</b></div>");
  assert.equal(unwrapSent("<div>Hi</div><div>there</div>"), "<div>Hi</div><div>there</div>");
});

test("the font shown is read from what the browser reports at the cursor", () => {
  assert.equal(fontNameOf(""), "Arial");
  assert.equal(fontNameOf("Arial, Helvetica, sans-serif"), "Arial");
  assert.equal(fontNameOf('"Times New Roman", Times, serif'), "Times New Roman");
  assert.equal(fontNameOf("'courier new', Courier, monospace"), "Courier New");
  assert.equal(fontNameOf("Aptos"), "Aptos");
});

test("every email font carries a fallback and a name that reads back", () => {
  for (const f of EMAIL_FONTS) {
    assert.ok(f.stack.split(",").length >= 2, f.name);
    assert.equal(fontNameOf(f.stack), f.name);
  }
});

test("the size shown is 12 until a size is set", () => {
  assert.equal(sizeLabelOf(""), "12");
  assert.equal(sizeLabelOf("5"), "18");
  assert.equal(sizeLabelOf("3"), "12");
});

test("a complete typed address is kept, not swapped for a look-alike (MTD-115)", () => {
  // One letter before the @ is too little to guess a person from.
  assert.deepEqual(suggest(pool, "c@example.com", []).map((s) => s.address), []);
  const near = suggest(pool, "ccanlubo@sentire.solutions", []);
  assert.equal(near[0]?.address, "crcanlubo@sentire.solutions");
  assert.equal(defaultHighlight("ccanlubo@sentire.solutions", near), -1);
  assert.equal(defaultHighlight("cr", suggest(pool, "cr", [])), 0);
  const exact = suggest(pool, "crcanlubo@sentire.solutions", []);
  assert.equal(defaultHighlight("CRCanlubo@sentire.solutions", exact), 0);
  assert.equal(defaultHighlight("zzz", []), -1);
});

test("a shared mailbox found in the organization list is labelled as shared", () => {
  const merged = mergeSuggestions([
    [{ name: "Support", address: "support@sentire.solutions", source: "org" }],
    [{ name: "Support", address: "support@sentire.solutions", source: "shared" }],
  ]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].source, "shared");
});

test("importance is read from the Importance and X-Priority headers", async () => {
  const { importanceOf } = await import("../src/lib/compose.ts");
  assert.equal(importanceOf("High", ""), "high");
  assert.equal(importanceOf("", "1 (Highest)"), "high");
  assert.equal(importanceOf("low", "1"), "low");
  assert.equal(importanceOf("", "5 (Lowest)"), "low");
  assert.equal(importanceOf("", "3"), "normal");
  assert.equal(importanceOf("", ""), "normal");
});

test("mailparser's folded priority header reads as importance", async () => {
  const { importanceOf } = await import("../src/lib/compose.ts");
  const MailComposer = (await import("nodemailer/lib/mail-composer/index.js")).default;
  const { simpleParser } = await import("mailparser");
  for (const [headers, want] of [
    [{ Importance: "high", "X-Priority": "1 (Highest)" }, "high"],
    [{ Importance: "low", "X-Priority": "5 (Lowest)" }, "low"],
    [{}, "normal"],
  ] as const) {
    const raw = await new MailComposer({ from: "a@b.c", to: "d@e.f", subject: "x", text: "t", headers }).compile().build();
    const p = await simpleParser(raw);
    assert.equal(importanceOf(String(p.headers.get("priority") ?? p.headers.get("importance") ?? ""), String(p.headers.get("x-priority") ?? "")), want);
  }
});

test("personal addresses: reserved names, shape and look-alikes are refused", async () => {
  const { localProblem } = await import("../src/lib/names.ts");
  for (const ok of ["ana.reyes", "ben2", "maria.santos.88"]) assert.equal(localProblem(ok), null, ok);
  for (const bad of ["admin", "support", "no.reply", "sentire.team", "mailtide1", "ab", ".ana", "ana.", "ana..reyes", "ana_reyes", "12345", "x".repeat(33)])
    assert.notEqual(localProblem(bad), null, bad);
});

test("connect a domain: shape, registry endings, shared and Sentire domains", async () => {
  const { domainShapeProblem } = await import("../src/lib/domainrules.ts");
  const shared = ["mail.sentire.solutions"], sentire = ["sentire.solutions"];
  for (const ok of ["reyesbakery.ph", "mcrctas.com", "shop.example.com.ph"]) assert.equal(domainShapeProblem(ok, shared, sentire), null, ok);
  for (const bad of ["co.uk", "com.ph", "https://x.com", "x", "-a.com", "mail.sentire.solutions", "a.mail.sentire.solutions", "sentire.solutions", "mx.sentire.solutions"])
    assert.notEqual(domainShapeProblem(bad, shared, sentire), null, bad);
});

test("Sentire Cloud: signature check matches Cloud's signBody, states and roles map as decided", async () => {
  const { createHmac } = await import("node:crypto");
  const { verifyCloudSignature, mailBehaviour, roleFromCloud, mailLimits } = await import("../src/lib/cloudmap.ts");
  const body = JSON.stringify({ specversion: "sentire.event.v1", type: "account.entitlement.changed", data: { state: "ACTIVE" } });
  const t = 1796100000;
  const sig = `t=${t},v1=${createHmac("sha256", "s3cret").update(`${t}.${body}`).digest("hex")}`;
  assert.equal(verifyCloudSignature(["old", "s3cret"], sig, body, t + 10), true);
  assert.equal(verifyCloudSignature(["s3cret"], sig, body + " ", t + 10), false);
  assert.equal(verifyCloudSignature(["s3cret"], sig, body, t + 301), false);
  assert.equal(verifyCloudSignature(["nope"], sig, body, t), false);
  assert.equal(verifyCloudSignature(["s3cret"], null, body, t), false);
  assert.deepEqual([mailBehaviour("ACTIVE").sending, mailBehaviour("READ_ONLY").sending, mailBehaviour("READ_ONLY").receiving, mailBehaviour("OFF").sending], [true, false, true, false]);
  assert.deepEqual(["OWNER", "ADMIN", "BILLING", "MEMBER"].map((r) => roleFromCloud(r as never)), ["Org Owner", "Org Admin", "Billing Manager", "Member"]);
  assert.deepEqual(mailLimits({ "mail.storage_gb_per_mailbox": 10, "mail.send_per_hour": 100 }), { quotaMb: 10240, sendPerHour: 100, maxMailboxes: null });
});
