import { test } from "node:test";
import assert from "node:assert/strict";
import * as commands from "../js/editing/commands.js";
import { prefixLength } from "../js/editing/source.js";
import { apply } from "./editing-helpers.js";

function random(seed) {
  return (limit) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor((seed / 2 ** 32) * limit);
  };
}

const PIECES = [
  "kopi",
  "susu",
  " ",
  " ",
  " ",
  "\n",
  "\n",
  "\n\n",
  "**",
  "*",
  "~~",
  "`",
  "```",
  "# ",
  "> ",
  "- ",
  "1. ",
  "[ ] ",
  "|",
  "| - |",
  "[",
  "](",
  ")",
  "!",
  "\\",
  "---",
  "😀",
  "  ",
  "https://a.id",
];
// Varian "_" dan "~" tunggal dinormalkan saat dipasang ulang, jadi tidak ikut uji bolak-balik.
const KINDS = [
  "heading",
  "bold",
  "italic",
  "strike",
  "code",
  "quote",
  "list",
  "ordered",
  "task",
  "link",
  "image",
  "table",
  "rule",
];

function makeText(next) {
  return Array.from({ length: next(30) }, () => PIECES[next(PIECES.length)]).join("");
}

function check(text, edit, label) {
  if (edit === null) return;
  assert.ok(edit.from >= 0 && edit.from <= edit.to && edit.to <= text.length, label);
  const after = apply(text, edit);
  assert.ok(edit.start >= 0 && edit.start <= edit.end && edit.end <= after.length, label);
}

function everyCommand(state, next) {
  const { text } = state;
  const line = next(text.split("\n").length + 1);
  return [
    ...KINDS.map((kind) => [kind, () => commands.applyMark(state, kind)]),
    ...KINDS.map((kind) => [`jatuh ${kind}`, () => commands.applyMarkToLine(text, line, kind)]),
    ["enter", () => commands.pressEnter(state)],
    ["tab", () => commands.pressTab(state, false)],
    ["shift-tab", () => commands.pressTab(state, true)],
    ["centang", () => commands.toggleTask(text, line)],
    ["bahasa", () => commands.setCodeLanguage(text, line, "js")],
    ["pindah", () => commands.moveLines(text, line, line + next(3) + 1, next(8))],
    ["tautan", () => commands.wrapLink(state, "https://b.id")],
  ];
}

test("semua perintah selalu menghasilkan edit yang sah", () => {
  const next = random(7);
  for (let round = 0; round < 4000; round += 1) {
    const text = makeText(next);
    const a = next(text.length + 1);
    const b = next(3) ? next(text.length + 1) : a;
    const state = { text, start: Math.min(a, b), end: Math.max(a, b) };
    for (const [name, run] of everyCommand(state, next)) {
      check(text, run(), `${name} ${JSON.stringify(state)}`);
    }
  }
});

test("tebal, miring, coret dua kali mengembalikan teks", () => {
  const next = random(11);
  for (let round = 0; round < 20000; round += 1) {
    const text = makeText(next).replaceAll("\n", " ");
    const a = next(text.length + 1);
    const b = next(text.length + 1);
    if (a === b) continue;
    const state = { text, start: Math.min(a, b), end: Math.max(a, b) };
    for (const kind of ["bold", "italic", "strike"]) {
      if (kind === "strike" && /(^|[^~])~([^~]|$)/.test(text)) continue;
      const first = commands.applyMark(state, kind);
      if (!first) continue;
      const middle = { text: apply(text, first), start: first.start, end: first.end };
      // Melepas "**# a**" memunculkan judul; awalan baru itu memang tidak dibungkus lagi.
      if (prefixLength(middle.text) > prefixLength(text)) continue;
      const second = commands.applyMark(middle, kind);
      const back = second ? apply(middle.text, second) : middle.text;
      assert.equal(back, text, `${kind} ${JSON.stringify(state)}`);
    }
  }
});

test("kutipan dua kali mengembalikan teks", () => {
  const next = random(13);
  for (let round = 0; round < 3000; round += 1) {
    const text = makeText(next)
      .replaceAll("\n", " ")
      .replace(/^[ >]+/, "");
    const a = next(text.length + 1);
    const b = next(text.length + 1);
    if (a === b) continue;
    const state = { text, start: Math.min(a, b), end: Math.max(a, b) };
    const first = commands.applyMark(state, "quote");
    const middle = { text: apply(text, first), start: first.start, end: first.end };
    assert.equal(apply(middle.text, commands.applyMark(middle, "quote")), text, text);
  }
});

test("dokumen jahat tidak membekukan halaman", () => {
  const hostile = [
    "[".repeat(20000),
    "[](".repeat(7000),
    "`a``".repeat(5000),
    "> ".repeat(9000),
    "*".repeat(20000),
    "|".repeat(20000),
    " ".repeat(20000) + "x",
    "- a\n".repeat(3000),
  ];
  const started = performance.now();
  for (const text of hostile) {
    const middle = Math.floor(text.length / 2);
    const state = { text, start: middle, end: middle + 1 };
    for (const [name, run] of everyCommand(state, random(1))) check(text, run(), name);
  }
  assert.ok(performance.now() - started < 8000);
});
