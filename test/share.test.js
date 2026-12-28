import { test } from "node:test";
import assert from "node:assert/strict";
import { deflateRawSync } from "node:zlib";
import { packLink, unpackLink } from "../js/share.js";

test("tautan bisa dibuka lagi, dengan atau tanpa #", async () => {
  const text = "# Halo 😀\n\nkopi susu ".repeat(50);
  const hash = await packLink(text);
  assert.match(hash, /^d1\.[\w-]+$/);
  assert.equal(await unpackLink(hash), text);
  assert.equal(await unpackLink(`#${hash}`), text);
  assert.equal(await unpackLink(await packLink("")), "");
});

test("tautan rusak atau asing menghasilkan null", async () => {
  for (const hash of ["", "#", "bagian-2", "d1.", "d1.!!!", "d1.AAAA", "d2.abc", "d1.a", null]) {
    assert.equal(await unpackLink(hash), null, String(hash));
  }
  const cut = (await packLink("halo semuanya")).slice(0, -4);
  assert.equal(await unpackLink(cut), null);
});

test("isi lebih dari 400.000 karakter ditolak", async () => {
  assert.equal((await unpackLink(await packLink("a".repeat(400_000)))).length, 400_000);
  assert.equal(await unpackLink(await packLink("a".repeat(400_001))), null);
  const bomb = deflateRawSync(Buffer.alloc(50_000_000, 97)).toString("base64url");
  assert.equal(await unpackLink(`d1.${bomb}`), null);
});
