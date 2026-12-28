import { test } from "node:test";
import assert from "node:assert/strict";
import { ago, countWords, fileName, readingTime } from "../js/words.js";

test("penanda, bahasa pagar, dan alamat tidak dihitung", () => {
  assert.equal(countWords("# Halo **dunia**"), 2);
  assert.equal(countWords("```js\nlet a\n```"), 2);
  assert.equal(countWords("- [x] beli [gula](https://a.id/b) https://c.id\n1. anak-anak"), 3);
  assert.equal(countWords("Привет 世界 مرحبا"), 3);
  assert.equal(countWords("| - |\n---\n> "), 0);
});

test("waktu baca", () => {
  assert.equal(readingTime(10), "1 menit baca");
  assert.equal(readingTime(200), "1 menit baca");
  assert.equal(readingTime(2400), "12 menit baca");
});

test("waktu relatif", () => {
  const now = new Date(2026, 11, 28, 12).getTime();
  const hour = 3_600_000;
  assert.equal(ago(now - 1000, now), "baru saja");
  assert.equal(ago(now - hour / 12, now), "5 menit lalu");
  assert.equal(ago(now - 3 * hour, now), "3 jam lalu");
  assert.equal(ago(now - 30 * hour, now), "kemarin");
  assert.equal(ago(now - 96 * hour, now), "4 hari lalu");
  assert.equal(ago(new Date(2026, 11, 12).getTime(), now), "12 Des 2026");
});

test("nama berkas aman", () => {
  assert.equal(fileName("Tugas: Basis Data / 1?", "md"), "Tugas-Basis-Data-1.md");
  assert.equal(fileName("../..", ".html"), "catatan.html");
  assert.equal(fileName("Привет мир", "md"), "Привет-мир.md");
  assert.equal(fileName("a".repeat(80), "md"), `${"a".repeat(60)}.md`);
  assert.equal(fileName("CON", "md"), "catatan-CON.md");
});
