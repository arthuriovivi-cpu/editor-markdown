// Uji tanda inline dan penyaringan alamat.

import assert from "node:assert/strict";
import { test } from "node:test";
import { read } from "../js/markdown/blocks.js";
import { plainInline, renderInline } from "../js/markdown/inline.js";
import { toHtml } from "../js/markdown/render.js";

const cases = [
  ["***dua***", "<em><strong>dua</strong></em>"],
  ["snake_case_saja", "snake_case_saja"],
  ["*a **b** c*", "<em>a <strong>b</strong> c</em>"],
  ["~~coret~~ ~satu~", "<del>coret</del> <del>satu</del>"],
  ["`` a`b ``", "<code>a`b</code>"],
  ["a  \nb\\\nc", "a<br>b<br>c"],
  ["\\*bukan\\* &copy; &#169; &entah;", "*bukan* © © &amp;entah;"],
  ["<kbd>Ctrl</kbd> H<sub>2</sub>O<br>", "<kbd>Ctrl</kbd> H<sub>2</sub>O<br>"],
  ['<b>x</b> <u a="1">y</u>', "&lt;b&gt;x&lt;/b&gt; &lt;u a=&quot;1&quot;&gt;y&lt;/u&gt;"],
  ["<u>belum", "&lt;u&gt;belum"],
  ["*a <u>b* c</u>", "*a <u>b* c</u>"],
  ["[a](/x(1)) [b](#c 'j')", '<a href="/x(1)">a</a> <a href="#c" title="j">b</a>'],
  ["[dalam [luar](/a)](/b)", '[dalam <a href="/a">luar</a>](/b)'],
  ["![*a* [b](/c)](d.png)", '<img src="d.png" alt="a b" loading="lazy">'],
];

test("tanda inline menjadi HTML yang benar", () => {
  for (const [source, expected] of cases) assert.equal(renderInline(source), expected, source);
});

test("alamat polos tidak membawa tanda baca di ujung", () => {
  const out = renderInline("(lihat www.a.com/x_(y)). https://b.id/?q=1!");
  assert.match(out, /href="http:\/\/www\.a\.com\/x_\(y\)"[^>]*>www\.a\.com\/x_\(y\)<\/a>\)\./);
  assert.match(out, /href="https:\/\/b\.id\/\?q=1" target="_blank" rel="noopener noreferrer"/);
  assert.equal(renderInline("xhttp://a.com"), "xhttp://a.com");
});

test("teks polos tanpa tanda", () => {
  assert.equal(plainInline("**a** `b` [c](d) ![e](f) <u>g</u>"), "a b c e g");
});

const unsafe = [
  "javascript:alert(1)",
  "JaVaScRiPt:alert(1)",
  "&#106;avascript:alert(1)",
  "javascript&#58;alert(1)",
  "javascript&colon;alert(1)",
  "java&#9;script:alert(1)",
  "&#1;javascript:alert(1)",
  "data:text/html,<script>alert(1)</script>",
  "data:image/svg+xml;base64,AAAA",
  "vbscript:x",
  "file:///etc/passwd",
];

function addresses(html) {
  return [...html.matchAll(/(?:href|src)="([^"]*)"/g)].map((match) => match[1]);
}

test("skema berbahaya tidak pernah menjadi tautan atau gambar", () => {
  for (const url of unsafe) {
    const forms = [`[a](<${url}>)`, `![a](<${url}>)`, `[a][r]\n\n[r]: <${url}>`, `<${url}>`];
    for (const source of forms) {
      for (const address of addresses(toHtml(read(source)))) {
        assert.doesNotMatch(address, /^(javascript|data|vbscript|file):/i, source);
      }
    }
  }
});

test("atribut selalu diloloskan", () => {
  const out = renderInline('[a"<](/b"c \'"><img src=x>\') ![">](d.png)');
  assert.doesNotMatch(out, /<img src=x>/);
  assert.match(out, /href="\/b%22c"/);
  assert.match(out, /alt="&quot;&gt;"/);
});

test("gambar data hanya untuk jenis yang diizinkan", () => {
  assert.match(renderInline("![a](data:image/png;base64,iVBOR=)"), /<img src="data:image\/png/);
  assert.doesNotMatch(renderInline("[a](data:image/png;base64,iVBOR=)"), /<a /);
  assert.doesNotMatch(renderInline("![a](mailto:x@y.id)"), /<img/);
});

test("catatan kaki tetap jadi teks, tidak berubah jadi tautan", () => {
  const html = toHtml(read("teks[^1]\n\n[^1]: catatan"));
  assert.ok(!html.includes("<a"), html);
  assert.ok(html.includes("[^1]"), html);
});
