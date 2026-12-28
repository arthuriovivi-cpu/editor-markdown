import { test } from "node:test";
import assert from "node:assert/strict";
import { applyMark, wrapLink } from "../js/editing/commands.js";
import { at, show } from "./editing-helpers.js";

const mark = (marked, kind, options) => {
  const state = at(marked);
  return show(state, applyMark(state, kind, options));
};

const cases = [
  ["tebal membungkus pilihan", "aku ⟦suka⟧ kopi", "bold", "aku **⟦suka⟧** kopi"],
  ["tebal dilepas, penanda di luar", "aku **⟦suka⟧** kopi", "bold", "aku ⟦suka⟧ kopi"],
  ["tebal dilepas, penanda ikut terpilih", "aku ⟦**suka**⟧ kopi", "bold", "aku ⟦suka⟧ kopi"],
  ["garis bawah ganda juga tebal", "__⟦suka⟧__", "bold", "⟦suka⟧"],
  ["spasi tepi tetap di luar", "a⟦ kopi ⟧b", "bold", "a **⟦kopi⟧** b"],
  ["awalan daftar tetap di luar", "⟦- [ ] beli gula⟧", "italic", "- [ ] *⟦beli gula⟧*"],
  ["beberapa baris", "⟦# satu\n\n> dua⟧", "bold", "# **⟦satu**\n\n> **dua⟧**"],
  ["dua tebal terpisah dibungkus utuh", "⟦**a** dan **b**⟧", "bold", "**⟦**a** dan **b**⟧**"],
  ["bintang tiga dikurangi tebal", "***⟦x⟧***", "bold", "*⟦x⟧*"],
  ["bintang tiga dikurangi miring", "***⟦x⟧***", "italic", "**⟦x⟧**"],
  ["miring di dalam tebal ditambahkan", "**⟦x⟧**", "italic", "***⟦x⟧***"],
  ["butir bintang bukan miring", "* ⟦apel⟧", "italic", "* *⟦apel⟧*"],
  ["garis bawah di tengah kata bukan miring", "a_⟦dan⟧_b", "italic", "a_*⟦dan⟧*_b"],
  ["coret", "⟦batal⟧", "strike", "~~⟦batal⟧~~"],
  ["kursor di kata", "ko|pi enak", "bold", "**ko|pi** enak"],
  ["kursor di kata tebal melepas", "**ko|pi**", "bold", "ko|pi"],
  ["kursor di tempat kosong", "aku |", "bold", "aku **|**"],
  ["pasangan kosong dihapus", "aku **|**", "bold", "aku |"],
  ["lompat ke belakang penutup", "**dua kata|**", "bold", "**dua kata**|"],
  ["lompat untuk miring", "*halo|*", "italic", "*halo*|"],
  ["kode sebaris", "pakai ⟦npm test⟧ ya", "code", "pakai `⟦npm test⟧` ya"],
  ["kode berisi backtick", "⟦a`b⟧", "code", "``⟦a`b⟧``"],
  ["kode dilepas", "`np|m`", "code", "np|m"],
  ["baris kosong jadi blok kode", "a\n|", "code", "a\n\n```\n|\n```"],
  ["banyak baris jadi blok kode", "⟦x\ny⟧\nz", "code", "```\n⟦x\ny⟧\n```\n\nz"],
  ["pagar lebih panjang", "⟦a\n```\nx\n```⟧", "code", "````\n⟦a\n```\nx\n```⟧\n````"],
  ["blok kode dilepas", "```js\nle|t a\n```", "code", "le|t a"],
  ["tautan dari pilihan", "lihat ⟦ini⟧", "link", "lihat [ini](⟦https://⟧)"],
  ["tautan dari alamat", "⟦https://a.id⟧", "link", "[|](https://a.id)"],
  ["tautan kosong", "|", "link", "[⟦teks⟧](https://)"],
  ["tautan dilepas", "[si|ni](https://a.id)", "link", "⟦sini⟧"],
  ["gambar kosong", "|", "image", "![⟦keterangan⟧](https://)"],
];

for (const [name, before, kind, after] of cases) {
  test(name, () => assert.equal(mark(before, kind), after));
}

test("tekan Tebal, ketik, tekan Tebal", () => {
  assert.equal(mark("|", "bold"), "**|**");
  assert.equal(mark("**kopi|**", "bold"), "**kopi**|");
});

test("bahasa dipasang pada pagar dan tautan bisa diisi lengkap", () => {
  assert.equal(mark("|", "code", { language: "js" }), "```js\n|\n```");
  const options = { url: "https://a.id/x y", label: "A" };
  assert.equal(mark("|", "link", options), "[A](https://a.id/x%20y)|");
});

test("tebal di dalam blok kode tidak berbuat apa-apa", () => {
  assert.equal(mark("```\n⟦a⟧\n```", "bold"), null);
});

test("alamat ditempel di atas pilihan menjadi tautan", () => {
  const state = at("baca ⟦dokumen ini⟧ ya");
  assert.equal(
    show(state, wrapLink(state, "https://a.id")),
    "baca [dokumen ini](https://a.id)| ya",
  );
  assert.equal(wrapLink(state, "bukan alamat"), null);
  assert.equal(wrapLink(at("ha|lo"), "https://a.id"), null);
});
