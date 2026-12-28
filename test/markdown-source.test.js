// Uji lapisan berwarna dan daftar tanda di posisi kursor.

import assert from "node:assert/strict";
import { test } from "node:test";
import { read } from "../js/markdown/blocks.js";
import { toHtml } from "../js/markdown/render.js";
import { marksAt, paintSource } from "../js/markdown/source.js";

const ENTITIES = { "&lt;": "<", "&gt;": ">", "&amp;": "&", "&quot;": '"' };

function textOf(html) {
  return html.replace(/<[^>]*>/g, "").replace(/&(lt|gt|amp|quot);/g, (entity) => ENTITIES[entity]);
}

const PIECES = [
  ..."ab \t*_~`[]()<>#!|\\&-+.:\"'={}$/",
  "**",
  "```",
  "- ",
  "1. ",
  "> ",
  "- [x] ",
  "](u)",
  "|-|",
  "https://a.id",
  "<u>",
  "</u>",
  "<!--",
  "-->",
  "[a]: ",
  "    ",
  "js",
];

function randomDocuments(count) {
  let seed = 7;
  const next = (limit) => {
    seed = (seed * 48271) % 2147483647;
    return seed % limit;
  };
  const line = () => Array.from({ length: next(8) }, () => PIECES[next(PIECES.length)]).join("");
  return Array.from({ length: count }, () => Array.from({ length: next(8) }, line).join("\n"));
}

test("teks tiap baris lapisan sama persis dengan sumbernya", () => {
  for (const source of randomDocuments(4000)) {
    const doc = read(source);
    const painted = paintSource(doc);
    assert.deepEqual(painted.map(textOf), doc.lines, JSON.stringify(source));
    for (const line of painted) {
      assert.equal(line.split("<span").length, line.split("</span>").length, line);
    }
    assert.doesNotThrow(() => toHtml(doc));
    for (let offset = 0; offset <= source.length; offset += 3) marksAt(doc, offset);
  }
});

test("tanda dan isinya diberi kelas", () => {
  const [line] = paintSource(read("## **a**"));
  assert.equal(
    line,
    '<span class="mark mark-heading">##</span> <span class="in in-heading">' +
      '<span class="mark mark-bold">**</span><span class="in in-bold">a</span>' +
      '<span class="mark mark-bold">**</span></span>',
  );
  assert.equal(paintSource(read("- [ ] x"))[0], '<span class="mark mark-task">- [ ]</span> x');
  assert.equal(paintSource(read("a\n\nb"))[1], "");
});

test("baris di dalam pagar kode diwarnai", () => {
  const lines = paintSource(read("```js\nconst a = 1;\n```"));
  assert.match(lines[0], /mark-code">```<\/span><span class="in in-lang">js</);
  assert.match(lines[1], /^<span class="in in-code"><span class="tok-keyword">const/);
});

function at(source) {
  const offset = source.indexOf("^");
  return marksAt(read(source.replace("^", "")), offset);
}

test("tanda aktif di posisi kursor", () => {
  assert.deepEqual(at("^**a**"), ["bold"]);
  assert.deepEqual(at("**a**^"), ["bold"]);
  assert.deepEqual(at("x ^y **a**"), []);
  assert.deepEqual(at("## a *b^*"), ["heading", "italic"]);
  assert.deepEqual(at("> - a\n>   1. **[b^](c)**"), ["quote", "ordered", "bold", "link"]);
  assert.deepEqual(at("- [ ] a^"), ["task"]);
  assert.deepEqual(at("- ```\n  **^**\n  ```"), ["list", "code"]);
  assert.deepEqual(at("```^\n```"), ["code"]);
  assert.deepEqual(at("| a |\n|---|\n| `b^` |"), ["table", "code"]);
  assert.deepEqual(at("a\r\n\r\n![x^](y)".replace(/\r/g, "")), ["image"]);
});
