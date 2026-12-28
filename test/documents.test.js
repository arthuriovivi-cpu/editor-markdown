import { test } from "node:test";
import assert from "node:assert/strict";
import { openDocuments } from "../js/documents.js";

function fakeStorage() {
  const data = new Map();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
    key: (i) => [...data.keys()][i] ?? null,
    get length() {
      return data.size;
    },
  };
}

test("membuat, menyimpan, dan membaca lagi sesudah dibuka ulang", () => {
  const storage = fakeStorage();
  const store = openDocuments(storage);
  const id = store.create({ text: "# Catatan **Kuliah**", flavour: "anggur", updated: 5 });
  assert.equal(store.currentId, id);
  assert.equal(store.save(id, { text: "# Basis Data\nisi", flavour: "anggur", caret: 3 }), true);
  const again = openDocuments(storage);
  assert.equal(again.currentId, id);
  assert.equal(again.read(id).caret, 3);
  assert.deepEqual(
    again.list().map(({ title, words, flavour }) => [title, words, flavour]),
    [["Basis Data", 3, "anggur"]],
  );
});

test("daftar diurutkan dari yang terbaru dan mengetik hanya menulis satu dokumen", () => {
  const storage = fakeStorage();
  const store = openDocuments(storage);
  const old = store.create({ text: "lama", updated: 1 });
  const fresh = store.create({ text: "baru", updated: 2, flavour: "Salah!" });
  assert.deepEqual(
    store.list().map((item) => item.id),
    [fresh, old],
  );
  assert.equal(store.read(fresh).flavour, null);
  const written = [];
  const original = storage.setItem;
  storage.setItem = (key, value) => written.push(key) && original(key, value);
  store.save(old, { text: "lama sekali" });
  assert.deepEqual(written, [`jeli:doc:${old}`]);
});

test("hapus lalu urungkan", () => {
  const store = openDocuments(fakeStorage());
  const id = store.create({ text: "a" });
  const gone = store.remove(id);
  assert.equal(store.read(id), null);
  assert.equal(store.currentId, null);
  store.restore(gone);
  assert.equal(store.read(id).text, "a");
  assert.equal(store.currentId, id);
});

test("penyimpanan tidak ada, melempar, atau penuh: tetap jalan dari memori", () => {
  const throwing = () => {
    throw new Error("penuh");
  };
  const full = { ...fakeStorage(), setItem: throwing };
  for (const storage of [undefined, { getItem: throwing, setItem: throwing }, full]) {
    const store = openDocuments(storage);
    const id = store.create({ text: "a" });
    assert.equal(store.save(id, { text: "ab" }), false);
    assert.equal(store.read(id).text, "ab");
    assert.equal(store.list().length, 1);
  }
});

test("indeks rusak atau tidak cocok tidak menghilangkan dokumen", () => {
  for (const broken of ["{", "[1]", '{"ids":"x"}', '{"ids":["hantu"],"current":"hantu"}']) {
    const storage = fakeStorage();
    const id = openDocuments(storage).create({ text: "selamat" });
    storage.setItem("jeli:index", broken);
    storage.setItem("jeli:doc:rusak", "{oops");
    storage.setItem("jeli:doc:aneh", '{"text":5}');
    const store = openDocuments(storage);
    assert.deepEqual(
      store.list().map((item) => item.id),
      [id],
    );
    assert.equal(store.currentId, id);
  }
});

test("dua tab: baca mengikuti penyimpanan", () => {
  const storage = fakeStorage();
  const one = openDocuments(storage);
  const id = one.create({ text: "a" });
  const two = openDocuments(storage);
  two.save(id, { text: "dari tab dua" });
  assert.equal(one.read(id).text, "dari tab dua");
  const other = two.create({ text: "b" });
  assert.equal(one.list().length, 2);
  two.remove(other);
  assert.equal(one.list().length, 1);
});

test("judul tanpa penanda", () => {
  const { titleOf } = openDocuments(fakeStorage());
  assert.equal(titleOf("\n- [ ] beli **gula** di [toko](https://a.id)"), "beli gula di toko");
  assert.equal(titleOf("intro\n```\n# bukan\n```\n## `npm` *test*"), "npm test");
  assert.equal(titleOf("---\n\n"), "Tanpa judul");
  assert.equal(titleOf("x".repeat(90)).length, 60);
});
