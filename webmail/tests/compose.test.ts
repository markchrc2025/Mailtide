import { test } from "node:test";
import assert from "node:assert/strict";
import { applySignature, bareAddress, defaultSignature, isEmail, mergeSuggestions, splitTyped, suggest, type Suggestion } from "../src/lib/compose.ts";

const SIG = "Thank you,\n\nChristian R. Canlubo\nSentire Solutions";
const SHORT = "Thanks,\nChristian";

test("a new email gets the signature under an empty first line", () => {
  assert.equal(applySignature("", "", SIG), `\n\n${SIG}`);
  assert.equal(applySignature("Hello", "", SIG), `Hello\n\n${SIG}`);
});

test("a reply gets the signature above the quoted original", () => {
  const quoted = "\n\nOn Sat, Nov 28, 2026, Ana <ana@example.com> wrote:\n> Hi";
  assert.equal(applySignature(quoted, "", SHORT), `\n\n${SHORT}${quoted}`);
  assert.equal(applySignature(`Sure.${quoted}`, "", SHORT), `Sure.\n\n${SHORT}${quoted}`);
});

test("a forward gets the signature above the forwarded block", () => {
  const fwd = "\n\n---------- Forwarded message ----------\nFrom: a@b.co\n\nBody";
  assert.equal(applySignature(fwd, "", SHORT), `\n\n${SHORT}${fwd}`);
});

test("switching signatures swaps the old one in place", () => {
  const body = `Hello\n\n${SIG}`;
  assert.equal(applySignature(body, SIG, SHORT), `Hello\n\n${SHORT}`);
});

test("choosing no signature removes it and keeps the message and the quote", () => {
  assert.equal(applySignature(`Hello\n\n${SIG}`, SIG, ""), "Hello");
  const quoted = "\n\nOn Sat, Ana wrote:\n> Hi";
  assert.equal(applySignature(`Hello\n\n${SIG}${quoted}`, SIG, ""), `Hello${quoted}`);
});

test("a signature edited by hand is kept and the new one is added", () => {
  const edited = "Hello\n\nThank you,\n\nChris";
  assert.equal(applySignature(edited, SIG, SHORT), `${edited}\n\n${SHORT}`);
});

test("a signature with a dollar sign is inserted as written", () => {
  assert.equal(applySignature(`Hi\n\n${SHORT}`, SHORT, "Rates from $1 & up"), "Hi\n\nRates from $1 & up");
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
