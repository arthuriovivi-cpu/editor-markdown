// Penyimpanan dokumen di localStorage, dengan cadangan di memori kalau penyimpanan bermasalah.
import { countWords } from "./words.js";

const INDEX_KEY = "jeli:index";
const DOC_PREFIX = "jeli:doc:";
const TITLE_LIMIT = 60;

function plainText(value) {
  return value
    .replace(/^(?:\s*>)+/, "")
    .replace(/^\s*(?:(?:[-*+]|\d{1,9}[.)])\s+)?(?:\[[ xX]\]\s+)?(?:#{1,6}(?:\s+|$))?/, "")
    .replace(/!?\[([^[\]]*)\]\([^()]*\)/g, "$1")
    .replace(/<\/?[a-z][^<>]*>/gi, "")
    .replace(/\*+|~~|`+/g, "")
    .replace(/(^|[^\p{L}\p{N}])_+|_+(?![\p{L}\p{N}])/gu, "$1")
    .replace(/\\([!-/:-@[-`{-~])/g, "$1")
    .replace(/\|/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function titleOf(text) {
  let fallback = "";
  let fence = "";
  for (const line of String(text).split("\n")) {
    const mark = /^\s*(`{3,}|~{3,})/.exec(line)?.[1] ?? "";
    if (mark && (!fence || mark.startsWith(fence))) {
      fence = fence ? "" : mark;
      continue;
    }
    // Garis pemisah bukan judul.
    if (/^[\s\-*_=|:]*$/.test(line)) continue;
    const plain = plainText(line.slice(0, 500));
    if (!plain) continue;
    if (!fence && /^ {0,3}#{1,6}\s/.test(line)) return shorten(plain);
    fallback ||= plain;
  }
  return fallback ? shorten(fallback) : "Tanpa judul";
}

const shorten = (value) => Array.from(value).slice(0, TITLE_LIMIT).join("").trim();

const cleanFlavour = (value) =>
  typeof value === "string" && /^[a-z]{1,20}$/.test(value) ? value : null;

// Bentuk dokumen yang disimpan; null kalau datanya tidak bisa dipakai.
function cleanDocument(data) {
  if (!data || typeof data.text !== "string") return null;
  const caret = Number.isInteger(data.caret) ? data.caret : 0;
  return {
    text: data.text,
    updated: Number.isFinite(data.updated) ? data.updated : 0,
    flavour: cleanFlavour(data.flavour),
    caret: Math.min(data.text.length, Math.max(0, caret)),
  };
}

function parse(raw) {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

// Akses penyimpanan yang tidak pernah melempar. `ok` false berarti gagal.
function safeStorage(storage) {
  const attempt = (action) => {
    try {
      return { ok: true, value: action() };
    } catch {
      return { ok: false, value: null };
    }
  };
  return {
    get: (key) => attempt(() => storage.getItem(key)),
    set: (key, data) => attempt(() => storage.setItem(key, JSON.stringify(data))).ok,
    remove: (key) => attempt(() => storage.removeItem(key)).ok,
    keys: () =>
      attempt(() => Array.from({ length: storage.length ?? 0 }, (_, i) => storage.key(i))).value ??
      [],
  };
}

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export function openDocuments(storage) {
  const disk = safeStorage(storage);
  const memory = new Map();
  const unsaved = new Set();
  const removed = new Set();
  let current = null;

  function read(id) {
    if (removed.has(id)) return null;
    if (!unsaved.has(id)) {
      const found = disk.get(DOC_PREFIX + id);
      // Kosong padahal bisa dibaca: sudah dihapus dari tab lain.
      if (found.ok && found.value === null) memory.delete(id);
      const data = cleanDocument(parse(found.value));
      if (data) memory.set(id, data);
    }
    const data = memory.get(id);
    return data ? { id, ...data } : null;
  }

  function readIndex() {
    const data = parse(disk.get(INDEX_KEY).value);
    const ids = Array.isArray(data?.ids) ? data.ids.filter((id) => typeof id === "string") : [];
    return { ids, current: typeof data?.current === "string" ? data.current : null };
  }

  // Gabungan indeks, kunci yang benar-benar ada, dan isi memori.
  function allIds() {
    const stored = disk
      .keys()
      .filter((key) => key?.startsWith(DOC_PREFIX))
      .map((key) => key.slice(DOC_PREFIX.length));
    return [...new Set([...readIndex().ids, ...stored, ...memory.keys()])];
  }

  function writeIndex() {
    const ids = allIds().filter((id) => !removed.has(id));
    disk.set(INDEX_KEY, { ids, current });
  }

  function write(id, data) {
    memory.set(id, data);
    removed.delete(id);
    const saved = disk.set(DOC_PREFIX + id, data);
    if (saved) unsaved.delete(id);
    else unsaved.add(id);
    if (!readIndex().ids.includes(id)) writeIndex();
    return saved;
  }

  function list() {
    return allIds()
      .map(read)
      .filter(Boolean)
      .map(({ id, text, updated, flavour }) => ({
        id,
        title: titleOf(text),
        updated,
        words: countWords(text),
        flavour,
      }))
      .sort((a, b) => b.updated - a.updated);
  }

  function open(id) {
    if (!read(id)) return false;
    current = id;
    writeIndex();
    return true;
  }

  function create({ text = "", flavour, updated = Date.now() } = {}) {
    const id = newId();
    current = id;
    write(id, cleanDocument({ text, flavour, updated }));
    writeIndex();
    return id;
  }

  function save(id, { text, flavour, caret }) {
    const old = read(id);
    const next = {
      text: text ?? old?.text,
      flavour: flavour ?? old?.flavour,
      caret: caret ?? old?.caret,
    };
    // Waktu hanya maju kalau isinya berubah, supaya urutan daftar tidak loncat.
    next.updated = old && old.text === next.text ? old.updated : Date.now();
    const data = cleanDocument(next);
    return data ? write(id, data) : false;
  }

  function remove(id) {
    const found = read(id);
    if (!found) return null;
    memory.delete(id);
    unsaved.delete(id);
    removed.add(id);
    disk.remove(DOC_PREFIX + id);
    if (current === id) current = list()[0]?.id ?? null;
    writeIndex();
    return found;
  }

  function restore(found) {
    const data = cleanDocument(found);
    if (!data || typeof found.id !== "string") return false;
    current ??= found.id;
    const saved = write(found.id, data);
    writeIndex();
    return saved;
  }

  const last = readIndex().current;
  current = last && read(last) ? last : (list()[0]?.id ?? null);

  return {
    list,
    read,
    open,
    create,
    save,
    remove,
    restore,
    titleOf,
    get currentId() {
      return current;
    },
  };
}
