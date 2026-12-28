import { test } from "node:test";
import assert from "node:assert/strict";
import { applyMark, applyMarkToLine } from "../js/editing/commands.js";
import { moveLines, setCodeLanguage, toggleTask } from "../js/editing/commands.js";
import { apply, at, show } from "./editing-helpers.js";

const mark = (marked, kind, options) => {
  const state = at(marked);
  return show(state, applyMark(state, kind, options));
};

const cases = [
  ["judul 1", "Ha|lo", "heading", "# Ha|lo"],
  ["judul berputar ke 2", "# Ha|lo", "heading", "## Ha|lo"],
  ["judul 3 kembali polos", "### Ha|lo", "heading", "Ha|lo"],
  ["judul di dalam daftar", "- ap|el", "heading", "- # ap|el"],
  ["kutipan", "ha|lo", "quote", "> ha|lo"],
  ["kutipan dilepas", "> ha|lo", "quote", "ha|lo"],
  ["butir di baris kosong", "|", "list", "- |"],
  ["daftar jadi nomor", "⟦- a\n- b\n  - c\n- d⟧", "ordered", "⟦1. a\n2. b\n  1. c\n3. d⟧"],
  ["nomor jadi tugas", "⟦1. a\n2. b⟧", "task", "⟦- [ ] a\n- [ ] b⟧"],
  ["tugas dilepas", "- [x] a|", "task", "a|"],
  ["pilihan tetap pada kata yang sama", "a ⟦kata⟧ b", "list", "- a ⟦kata⟧ b"],
  ["garis pemisah", "a|", "rule", "a\n\n---\n|"],
  ["garis pemisah di tengah", "a|\n\nb", "rule", "a\n\n---\n|\n\nb"],
  ["garis pemisah di baris kosong", "a\n\n|\n\nb", "rule", "a\n\n---\n|\n\nb"],
];

for (const [name, before, kind, after] of cases) {
  test(name, () => assert.equal(mark(before, kind), after));
}

test("judul dengan tingkat tertentu, lalu dilepas", () => {
  assert.equal(mark("a|", "heading", { level: 2 }), "## a|");
  assert.equal(mark("## a|", "heading", { level: 2 }), "a|");
});

test("tabel baru rapi dan judul pertama terpilih", () => {
  assert.equal(
    mark("a|", "table", { rows: 1, cols: 2 }),
    "a\n\n| ⟦Kolom 1⟧ | Kolom 2 |\n| ------- | ------- |\n|         |         |",
  );
  assert.equal(mark("| a |\n| - |\n| ⟦b⟧ |", "table"), null);
});

const drop = (text, line, kind) => {
  const edit = applyMarkToLine(text, line, kind);
  return show({ text }, edit);
};

test("jeli dijatuhkan ke sebuah baris", () => {
  assert.equal(drop("a\nbeli kopi", 1, "heading"), "a\n# beli kopi|");
  assert.equal(drop("- beli kopi", 0, "bold"), "- **beli kopi**|");
  assert.equal(drop("- **beli kopi**", 0, "bold"), "- beli kopi|");
  assert.equal(drop("kopi", 0, "code"), "`kopi`|");
  assert.equal(drop("kopi", 0, "link"), "[kopi](https://)|");
  assert.equal(drop("a\nb\n\nc", 0, "image"), "a\nb\n\n![⟦keterangan⟧](https://)\n\nc");
  assert.equal(applyMarkToLine("```\nx\n```", 1, "heading"), null);
});

test("centang tugas di pratinjau", () => {
  assert.equal(apply("- [ ] a", toggleTask("- [ ] a", 0)), "- [x] a");
  assert.equal(apply("> 1. [X] a", toggleTask("> 1. [X] a", 0)), "> 1. [ ] a");
  assert.equal(toggleTask("a", 0), null);
});

test("ganti bahasa blok kode", () => {
  assert.equal(apply("```\nx\n```", setCodeLanguage("```\nx\n```", 0, "js")), "```js\nx\n```");
  assert.equal(apply("~~~py\n~~~", setCodeLanguage("~~~py\n~~~", 0, "")), "~~~\n~~~");
  assert.equal(setCodeLanguage("```\nx\n```", 2, "js"), null);
});

const move = (text, from, to, before) => {
  const edit = moveLines(text, from, to, before);
  return edit && apply(text, edit);
};

test("memindahkan blok menjaga satu baris kosong", () => {
  assert.equal(move("satu\n\ndua\n\ntiga", 4, 5, 0), "tiga\n\nsatu\n\ndua");
  assert.equal(move("satu\n\ndua\n\ntiga", 0, 1, 5), "dua\n\ntiga\n\nsatu");
  assert.equal(move("# J\nisi\n", 1, 2, 0), "isi\n\n# J\n");
  assert.equal(move("a\n\nb\n\nc\n", 0, 1, 4), "b\n\na\n\nc\n");
  assert.equal(move("- a\n\npar\n\n- b", 4, 5, 2), "- a\n\n- b\n\npar");
  assert.equal(move("> a\n\n> b\n\nc", 4, 5, 2), "> a\n\nc\n\n> b");
});

test("memindahkan butir daftar tidak menambah baris kosong", () => {
  assert.equal(move("- a\n- b\n- c", 2, 3, 0), "- c\n- a\n- b");
  assert.equal(move("1. a\n2. b\n3. c", 2, 3, 0), "1. c\n2. a\n3. b");
});

test("pindah ke tempat yang sama tidak ada edit", () => {
  assert.equal(move("a\n\nb", 0, 1, 0), null);
  assert.equal(move("a\n\nb", 0, 1, 1), null);
  assert.equal(move("a\n\nb", 0, 1, 2), null);
});
