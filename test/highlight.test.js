// Uji pewarna kode.

import assert from "node:assert/strict";
import { test } from "node:test";
import { findLanguage, highlight, LANGUAGES } from "../js/markdown/highlight.js";

function kinds(code, language) {
  const found = highlight(code, language).matchAll(/<span class="tok-(\w+)">([^<]*)<\/span>/g);
  return [...found].map(([, kind, text]) => `${kind}:${text}`);
}

test("daftar bahasa urut label dan bisa dicari lewat alias", () => {
  const labels = LANGUAGES.map((language) => language.label);
  assert.deepEqual(
    labels,
    [...labels].sort((a, b) => a.localeCompare(b, "en")),
  );
  assert.equal(findLanguage("TSX").id, "typescript");
  assert.equal(findLanguage("sh").id, "bash");
  assert.equal(findLanguage("tidak-ada"), null);
  assert.equal(highlight("<a>", "tidak-ada"), "&lt;a&gt;");
});

test("teks kode tidak berubah di semua bahasa", () => {
  const code = 'a "b" \'c\' `d ${e}` /* f */ // g # h <i j="k"> {l: 1} -m +n @o $p /q/ """r';
  for (const { id } of LANGUAGES) {
    const text = highlight(code, id).replace(/<[^>]*>/g, "");
    assert.equal(
      text,
      code.replace(/[<>"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]),
      id,
    );
  }
});

test("regex dibedakan dari pembagian", () => {
  assert.deepEqual(kinds("a / b / c", "js"), []);
  assert.deepEqual(kinds("x = /a\\/b/g", "js"), ["string:/a\\/b/g"]);
});

test("template dengan isi dan komentar bersarang", () => {
  assert.deepEqual(kinds("`a ${ {b: 1}.b } c`", "js"), [
    "string:`a ${",
    "property:b",
    "number:1",
    "property:b",
    "string:} c`",
  ]);
  assert.deepEqual(kinds("/* a /* b */ c */ 1", "rust"), ["comment:/* a /* b */ c */", "number:1"]);
});

test("string yang belum ditutup berhenti di akhir baris", () => {
  assert.deepEqual(kinds('"a\nif', "js"), ["string:&quot;a", "keyword:if"]);
  assert.deepEqual(kinds('x = """a\nb"""', "py"), [
    "string:&quot;&quot;&quot;a\nb&quot;&quot;&quot;",
  ]);
  assert.deepEqual(kinds("/* a\nb", "c"), ["comment:/* a\nb"]);
});

test("HTML mewarnai tag serta isi style dan script", () => {
  assert.deepEqual(kinds('<a href="x"><script>let a</script><style>p{top:0}</style>', "html"), [
    "tag:&lt;a",
    "property:href",
    "string:&quot;x&quot;",
    "tag:&gt;",
    "tag:&lt;script",
    "tag:&gt;",
    "keyword:let",
    "tag:&lt;/script",
    "tag:&gt;",
    "tag:&lt;style",
    "tag:&gt;",
    "tag:p",
    "property:top",
    "number:0",
    "tag:&lt;/style",
    "tag:&gt;",
  ]);
});

test("bahasa data dan diff", () => {
  assert.deepEqual(kinds('{"a": "b"}', "json"), ["property:&quot;a&quot;", "string:&quot;b&quot;"]);
  assert.deepEqual(kinds("- nama: x", "yaml"), ["property:nama"]);
  assert.deepEqual(kinds("-a\n+b", "diff"), ["deleted:-a", "inserted:+b"]);
  assert.deepEqual(kinds("SELECT 1", "sql"), ["keyword:SELECT", "number:1"]);
});
