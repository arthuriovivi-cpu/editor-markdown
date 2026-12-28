// Uji berkas HTML yang diunduh.

import assert from "node:assert/strict";
import { test } from "node:test";
import { buildPage, fontsFor } from "../js/export.js";
import { read } from "../js/markdown/blocks.js";
import { render } from "../js/markdown/render.js";

const page = (text, options = {}) => {
  const { blocks, headings } = render(read(text));
  const body = blocks.map(({ html }) => html).join("\n");
  return buildPage(
    { title: "Judul <aneh>", body, headings, flavour: "task", theme: "terang", ...options },
    { style: ".document{color:red}", fonts: options.fonts },
  );
};

test("judul halaman aman dari tanda kurung siku", () => {
  assert.ok(page("halo").includes("<title>Judul &lt;aneh&gt;</title>"));
});

test("tidak membawa skrip atau berkas dari luar", () => {
  const html = page("# A\n\n<script>alert(1)</script>");
  assert.ok(!/<script|<link|src="http/.test(html), html);
});

test("daftar isi muncul setelah judul utama, dan hanya kalau ada isinya", () => {
  const long = page("# Utama\n\n## Satu\n\n## Dua", { toc: true });
  assert.match(long, /<\/h1><nav class="contents"><p>Daftar isi<\/p>.*href="#dua">Dua</);
  assert.ok(!page("# Utama\n\n## Satu", { toc: true }).includes("<nav"));
  assert.ok(!page("# Utama\n\n## Satu\n\n## Dua").includes("<nav"));
});

test("latar gelap, terang, dan yang ikut perangkat", () => {
  assert.ok(!page("a").includes("color-scheme:dark"));
  assert.match(page("a", { theme: "gelap" }), /\.document\{color-scheme:dark/);
  assert.match(page("a", { theme: "ikut" }), /@media \(prefers-color-scheme:dark\)/);
});

test("huruf yang disertakan hanya yang dipakai", () => {
  assert.deepEqual(fontsFor("<p>a</p>"), ["google-sans-flex"]);
  assert.deepEqual(fontsFor("<p><em>a</em> <code>b</code></p>"), [
    "google-sans-flex",
    "google-sans-flex-italic",
    "google-sans-code",
  ]);
  const html = page("a", { fonts: { "google-sans-flex": "QUJD" } });
  assert.ok(html.includes("data:font/woff2;base64,QUJD"));
});

test("centangnya tetap terbaca di rasa yang terang", () => {
  assert.match(page("a", { flavour: "italic" }), /--on-accent:#1d1147/);
  assert.match(page("a", { flavour: "heading" }), /--on-accent:#fff/);
});
