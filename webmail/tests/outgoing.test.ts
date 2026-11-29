import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanOutgoing } from "../src/lib/mail.ts";

test("formatting written in the composer is kept", () => {
  const html = '<div><b>Bold</b> <i>it</i> <u>u</u> <span style="color:#B3261E;background-color:rgb(255, 242, 0)">c</span></div><ul><li>a</li></ul><div style="text-align:center">mid</div><a href="https://sentire.solutions">s</a>';
  const out = cleanOutgoing(html);
  for (const part of ["<b>Bold</b>", "<i>it</i>", "<u>u</u>", "color:#B3261E", "background-color:rgb(255, 242, 0)", "<ul><li>a</li></ul>", "text-align:center", 'href="https://sentire.solutions"'])
    assert.ok(out.includes(part), part);
});

test("anything that runs or loads is removed", () => {
  const out = cleanOutgoing('<div onclick="x()">a</div><script>alert(1)</script><img src="https://t/p.gif"><a href="javascript:alert(1)">x</a><iframe src="https://e"></iframe><div style="background:url(https://t/x)">b</div>');
  for (const bad of ["onclick", "<script", "<img", "javascript:", "<iframe", "url("]) assert.ok(!out.includes(bad), bad);
  assert.ok(out.includes("a") && out.includes("b"));
});

test("the quoted original keeps its bar on the left", () => {
  const out = cleanOutgoing('<blockquote style="margin:0 0 0 2px;padding-left:10px;border-left:2px solid #D8CFC3;color:#5E554C"><div>Hi</div></blockquote>');
  assert.ok(out.includes("border-left:2px solid #D8CFC3"));
  assert.ok(out.includes("padding-left:10px"));
});
