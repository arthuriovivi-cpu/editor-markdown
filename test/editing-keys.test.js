import { test } from "node:test";
import assert from "node:assert/strict";
import { pressEnter, pressTab } from "../js/editing/commands.js";
import { at, cell, show } from "./editing-helpers.js";

const enter = (marked) => show(at(marked), pressEnter(at(marked)));
const tab = (marked, back) => show(at(marked), pressTab(at(marked), back));

const enterCases = [
  ["butir berikutnya", "- apel|", "- apel\n- |"],
  ["nomor berikutnya dan sisanya diurutkan", "1. a|\n2. b\n3. c", "1. a\n2. |\n3. b\n4. c"],
  ["tugas baru belum dicentang", "- [x] a|", "- [x] a\n- [ ] |"],
  ["butir dibelah", "- kopi |susu", "- kopi\n- |susu"],
  ["butir kosong keluar dari daftar", "- a\n- |", "- a\n\n|"],
  ["butir kosong naik satu tingkat", "1. a\n   - |", "1. a\n2. |"],
  ["kutipan berlanjut", "> a|", "> a\n> |"],
  ["kutipan kosong selesai", "> a\n> |", "> a\n\n|"],
  ["lekukan di blok kode", "```\n  a|\n```", "```\n  a\n  |\n```"],
];

for (const [name, before, after] of enterCases) {
  test(`Enter: ${name}`, () => assert.equal(enter(before), after));
}

test("Enter di tempat biasa diserahkan ke peramban", () => {
  assert.equal(enter("halo|"), null);
  assert.equal(enter("⟦- a⟧"), null);
  assert.equal(enter("```\na|\n```"), null);
  assert.equal(enter("* * *|"), null);
});

const rows = "| a | b |\n| - | - |\n";

test("Enter di tabel menambah baris kosong", () => {
  const state = cell(rows + "| c‸ | d |");
  assert.equal(show(state, pressEnter(state), "‸"), rows + "| c | d |\n| ‸  |   |");
});

test("Enter di baris tabel kosong keluar dari tabel", () => {
  const state = cell(rows + "|‸   |   |");
  assert.equal(show(state, pressEnter(state), "‸"), rows + "\n‸");
});

test("Tab pindah sel, lalu menambah baris di ujung", () => {
  const first = cell("| a‸ | b |\n| - | - |\n| c | d |");
  assert.equal(show(first, pressTab(first)), "| a | ⟦b⟧ |\n| - | - |\n| c | d |");
  const second = cell("| a | b‸ |\n| - | - |\n| c | d |");
  assert.equal(show(second, pressTab(second)), "| a | b |\n| - | - |\n| ⟦c⟧ | d |");
  assert.equal(show(second, pressTab(second, true)), "| ⟦a⟧ | b |\n| - | - |\n| c | d |");
  const last = cell(rows + "| c | d‸ |");
  assert.equal(show(last, pressTab(last), "‸"), rows + "| c | d |\n| ‸  |   |");
  assert.equal(pressTab(cell("| ‸a |\n| - |"), true), null);
});

const tabCases = [
  ["masuk di bawah saudara", "- a\n- b|", false, "- a\n  - b|"],
  ["selebar penanda nomor", "1. a\n2. b|\n3. c", false, "1. a\n   1. b|\n2. c"],
  ["anak ikut pindah", "- a\n- b|\n  - c", false, "- a\n  - b|\n    - c"],
  ["keluar satu tingkat", "- a\n  - b|", true, "- a\n- b|"],
  ["butir pertama dibiarkan", "- a|\n- b", false, null],
  ["butir teratas tidak bisa keluar", "- a|", true, null],
  ["dua spasi di blok kode", "```\n|x\n```", false, "```\n  |x\n```"],
  ["kurangi lekukan kode", "```\n  x|\n```", true, "```\nx|\n```"],
  ["teks biasa: fokus tetap bisa pindah", "halo|", false, null],
];

for (const [name, before, back, after] of tabCases) {
  test(`Tab: ${name}`, () => assert.equal(tab(before, back), after));
}
