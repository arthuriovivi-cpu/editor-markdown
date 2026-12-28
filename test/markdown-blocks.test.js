// Uji pembacaan blok dan HTML yang dihasilkan.

import assert from "node:assert/strict";
import { test } from "node:test";
import { read } from "../js/markdown/blocks.js";
import { render, toHtml } from "../js/markdown/render.js";

const html = (text) => toHtml(read(text));

test("judul ATX dan setext mendapat id seperti GitHub", () => {
  const doc = read("# Halo, Dunia! #\n\nHalo Dunia\n---\n## Halo Dunia\n### ???");
  const { headings } = render(doc);
  assert.deepEqual(
    headings.map((heading) => [heading.level, heading.id, heading.line]),
    [
      [1, "halo-dunia", 0],
      [2, "halo-dunia-1", 2],
      [2, "halo-dunia-2", 4],
      [3, "bagian", 5],
    ],
  );
});

test("blok membawa baris awal dan akhir", () => {
  const doc = read("a\nb\n\n```js\nx\n```\n\n---");
  assert.deepEqual(
    doc.blocks.map(({ type, start, end }) => [type, start, end]),
    [
      ["paragraph", 0, 2],
      ["code", 3, 6],
      ["rule", 7, 8],
    ],
  );
  assert.equal(doc.blocks[1].lang, "js");
  assert.equal(doc.blocks[1].text, "x");
  assert.equal(doc.blocks[1].closed, true);
  assert.equal(read("~~~\nx").blocks[0].closed, false);
});

test("kode diberi bahasa kanonik dan data-line relatif", () => {
  assert.equal(
    html("> teks\n>\n> ```JS\n> 1\n> ```"),
    '<blockquote><p>teks</p>\n<figure class="code" data-line="2" data-lang="javascript" ' +
      'data-label="JavaScript"><pre tabindex="0"><code><span class="tok-number">1</span></code></pre></figure>' +
      "</blockquote>",
  );
  assert.match(html("```apa ini\n```"), /data-lang="apa" data-label="apa"/);
  assert.match(html("    x"), /data-lang="" data-label=""/);
});

test("html blok tidak berubah saat blok bergeser", () => {
  const block = "- [ ] a\n- b";
  const moved = render(read(`teks\n\n\n${block}`)).blocks[1].html;
  assert.equal(moved, render(read(block)).blocks[0].html);
});

test("daftar rapat, longgar, bersarang, dan nomor awal", () => {
  assert.equal(html("- a\n- b"), '<ul><li data-line="0">a</li><li data-line="1">b</li></ul>');
  assert.match(html("- a\n\n- b"), /<p>a<\/p>/);
  assert.match(html("3) a"), /<ol start="3">/);
  for (const indent of ["  ", "   ", "    "]) {
    assert.match(html(`- a\n${indent}- b`), /<li data-line="0">a\n<ul>/);
  }
  assert.match(html("- ```\n  x\n  ```\n\n  > q"), /<figure[^]*<blockquote><p>q/);
});

test("tugas dihitung dan bisa interaktif", () => {
  const doc = read("- [x] **satu**\n- [ ] dua\n  - [X] tiga");
  assert.deepEqual(render(doc).tasks, { done: 2, total: 3 });
  assert.match(toHtml(doc), /<input type="checkbox" aria-label="satu" checked disabled>/);
  assert.doesNotMatch(render(doc, { interactive: true }).blocks[0].html, /disabled/);
});

test("tabel memakai perataan dan menyamakan jumlah sel", () => {
  const out = html("| a | b | c |\n|:--|:-:|--:|\n| `x\\|y` |\n| 1 | 2 | 3 | 4 |");
  assert.match(out, /<th>a<\/th><th class="align-center">b<\/th><th class="align-right">c<\/th>/);
  assert.match(
    out,
    /<tr data-line="2"><td><code>x\|y<\/code><\/td><td class="align-center"><\/td>/,
  );
  assert.doesNotMatch(out, />4</);
});

test("catatan GitHub hanya di kutipan teratas dan harus berisi", () => {
  assert.equal(
    html("> [!tip]\n> isi"),
    '<aside class="note note-tip"><p class="note-title">Saran</p><p>isi</p></aside>',
  );
  assert.match(html("> [!NOTE]"), /<blockquote>/);
  assert.match(html("> > [!NOTE]\n> > x"), /<blockquote><blockquote>/);
});

test("komentar disembunyikan dan definisi rujukan tidak tampil", () => {
  assert.equal(
    html("<!-- a\nb -->\n\n[x]: /u\n\nhai <!-- z --> [x]"),
    '<p>hai  <a href="/u">x</a></p>',
  );
  assert.equal(html("<!-- belum ditutup"), "<p>&lt;!-- belum ditutup</p>");
});

test("masukan jahat tidak melempar dan tidak meluapkan tumpukan", () => {
  const inputs = ["[", "*", "`", ">", "(", "- ", "![", "](", "<u>", "[a](<"].map((part) =>
    part.repeat(10000),
  );
  inputs.push(Array.from({ length: 200 }, (_, i) => `${"  ".repeat(i)}- x`).join("\n"));
  for (const input of inputs) assert.doesNotThrow(() => toHtml(read(input)));
});
