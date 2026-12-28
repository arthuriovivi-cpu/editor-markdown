// Tebal, miring, coret, dan kode sebaris.
import {
  cellRanges,
  editBetween,
  fenceMap,
  lineAt,
  prefixLength,
  splitLines,
  tableAt,
} from "./source.js";

const MARKS = {
  bold: { marker: "**", chars: "*_", has: (n) => n % 4 >= 2, size: 2 },
  italic: { marker: "*", chars: "*_", has: (n) => n % 2 === 1, size: 1 },
  strike: {
    marker: "~~",
    chars: "~",
    has: (n, other = n) => (n === 1 && other === 1) || n % 4 >= 2,
    size: 2,
  },
};
const DELIMITERS = "*_~";
const WORD = /[\p{L}\p{M}\p{N}]/u;

const isSpace = (char) => char === undefined || /\s/.test(char);
const isWord = (char) => char !== undefined && WORD.test(char);

function backslashesBefore(text, at) {
  let count = 0;
  while (text[at - 1 - count] === "\\") count += 1;
  return count;
}

// Deretan karakter penanda yang sama, ke kiri atau ke kanan dari posisi `at`.
function runAt(text, at, step) {
  const first = step < 0 ? at - 1 : at;
  const char = text[first];
  if (char === undefined || !DELIMITERS.includes(char)) return null;
  let length = 1;
  while (text[first + step * length] === char) length += 1;
  const from = step < 0 ? at - length : at;
  const escaped = backslashesBefore(text, from) % 2;
  return { char, from: from + escaped, to: from + length };
}

// Pasangan penanda yang mengapit from..to dan memang bermakna `mark`.
function pairAround(text, from, to, mark) {
  const left = runAt(text, from, -1);
  const right = runAt(text, to, 1);
  if (!left || !right || left.char !== right.char) return null;
  const lengths = [left.to - left.from, right.to - right.from].sort((a, b) => a - b);
  const length = lengths[0];
  const insideWord = left.char === "_" && (isWord(text[left.from - 1]) || isWord(text[right.to]));
  const fits = mark.chars.includes(left.char) && mark.has(...lengths) && !insideWord;
  return { left, right, fits, even: lengths[0] === lengths[1], size: Math.min(mark.size, length) };
}

function containsMark(value, mark) {
  const runs = value.match(/\*+|_+|~+/g) ?? [];
  return runs.some((run) => mark.chars.includes(run[0]) && mark.has(run.length));
}

// Penanda bisa ada di luar pilihan, atau ikut terpilih (bahkan di balik penanda lain).
function findWrapper(text, from, to, mark) {
  const outside = pairAround(text, from, to, mark);
  if (outside?.fits) return outside;
  let start = from;
  let end = to;
  while (start < end && DELIMITERS.includes(text[start])) start += 1;
  while (end > start && DELIMITERS.includes(text[end - 1])) end -= 1;
  if (start === end) return null;
  // Lapisan penanda dibatasi supaya teks seperti "*_*_*_" tidak membekukan halaman.
  for (let layer = 0; layer < 8; layer += 1) {
    const pair = pairAround(text, start, end, mark);
    if (!pair) return null;
    const core = text.slice(start, end);
    const selected = pair.left.to > from || pair.right.from < to;
    // Penanda yang ikut terpilih harus seimbang dan tidak boleh milik dua frasa berbeda.
    const separate = selected && (!pair.even || containsMark(core, mark));
    if (pair.fits && !isSpace(core[0]) && !isSpace(core.at(-1)) && !separate) return pair;
    start = pair.left.from;
    end = pair.right.to;
  }
  return null;
}

// Buang spasi tepi, dan garis miring terbalik yang akan "memakan" penanda penutup.
export function trimSegment(text, from, to) {
  while (from < to && isSpace(text[from])) from += 1;
  while (to > from && isSpace(text[to - 1])) to -= 1;
  if (backslashesBefore(text, to) % 2) return trimSegment(text, from, to - 1);
  if (from < to && backslashesBefore(text, from) % 2) from -= 1;
  return { from, to };
}

/** Potongan per baris (dan per sel tabel) yang boleh diberi penanda. */
export function segmentsBetween(text, start, end) {
  const lines = splitLines(text);
  const fences = fenceMap(lines);
  const segments = [];
  for (let i = lineAt(lines, start); i <= lineAt(lines, end); i += 1) {
    if (fences[i]) continue;
    const line = lines[i];
    const prefix = prefixLength(line.text);
    const whole = [{ from: prefix, to: line.text.length }];
    const inTable = Boolean(tableAt(lines, fences, i));
    const parts = inTable ? cellRanges(line.text) : whole;
    for (const part of parts) {
      const from = Math.max(start, line.start + Math.max(part.from, prefix));
      const to = Math.min(end, line.start + part.to);
      if (from >= to) continue;
      const segment = trimSegment(text, from, to);
      // Pemisah tabel atau deretan penanda saja tidak perlu diberi penanda lagi.
      const value = text.slice(segment.from, segment.to);
      const isBare = /^[*_~]+$/.test(value) || (inTable && /^[:-]+$/.test(value));
      if (segment.from < segment.to && !isBare) segments.push(segment);
    }
  }
  return segments;
}

// Menyusun teks baru dari daftar sisipan/hapusan yang tidak saling menimpa.
function applyChanges(text, changes) {
  let result = "";
  let done = 0;
  for (const { at, remove, insert } of changes.toSorted((a, b) => a.at - b.at)) {
    result += text.slice(done, at) + insert;
    done = at + remove;
  }
  return result + text.slice(done);
}

// Posisi lama ke posisi baru; `after` menentukan sisi sisipan tempat posisi itu menempel.
function mapOffset(changes, offset, after) {
  let shift = 0;
  for (const { at, remove, insert } of changes) {
    if (at + remove < offset || (at + remove === offset && (remove > 0 || after))) {
      shift += insert.length - remove;
    } else if (at < offset) {
      shift -= offset - at;
    }
  }
  return offset + shift;
}

/** Memasang penanda pada semua potongan, atau melepasnya kalau semua sudah punya. */
export function toggleSegments(text, segments, kind) {
  const mark = MARKS[kind];
  const found = segments.map((segment) => ({
    ...segment,
    pair: findWrapper(text, segment.from, segment.to, mark),
  }));
  const unwrap = found.every((segment) => segment.pair);
  const changes = [];
  for (const { from, to, pair } of found) {
    if (unwrap) {
      changes.push({ at: pair.left.to - pair.size, remove: pair.size, insert: "" });
      changes.push({ at: pair.right.from, remove: pair.size, insert: "" });
    } else if (!pair) {
      changes.push({ at: from, remove: 0, insert: mark.marker });
      changes.push({ at: to, remove: 0, insert: mark.marker });
    }
  }
  const first = found[0];
  const last = found.at(-1);
  // Sesudah dilepas, pilih persis isi di antara penanda lama supaya bisa dipasang lagi di situ.
  const from = unwrap ? first.pair.left.to - first.pair.size : first.from;
  const to = unwrap ? last.pair.right.from + last.pair.size : last.to;
  return {
    text: applyChanges(text, changes),
    start: mapOffset(changes, from, true),
    end: mapOffset(changes, to, false),
    unwrap,
    map: (offset) => mapOffset(changes, offset, true),
  };
}

export function wordAt(text, caret) {
  const joins = (i) => isWord(text[i]) || (/['’-]/.test(text[i] ?? "") && isWord(text[i - 1]));
  let from = caret;
  let to = caret;
  while (from > 0 && joins(from - 1)) from -= 1;
  while (to < text.length && joins(to)) to += 1;
  return from < to ? { from, to } : null;
}

// Benar kalau tepat di depan kursor ada penanda penutup yang punya pembuka di baris ini.
function closesHere(text, caret, mark) {
  const right = runAt(text, caret, 1);
  if (!right || isSpace(text[caret - 1]) || DELIMITERS.includes(text[caret - 1])) return false;
  if (!mark.chars.includes(right.char) || !mark.has(right.to - right.from)) return false;
  const before = text.slice(text.lastIndexOf("\n", caret - 1) + 1, caret);
  const runs = before.matchAll(/\*+|_+|~+/g);
  return [...runs].some(
    (run) =>
      run[0][0] === right.char &&
      mark.has(run[0].length) &&
      !isSpace(before[run.index + run[0].length]),
  );
}

function toggleAtCaret(text, caret, kind) {
  const mark = MARKS[kind];
  const pair = pairAround(text, caret, caret, mark);
  if (pair?.fits) {
    const after = text.slice(0, caret - pair.size) + text.slice(caret + pair.size);
    return editBetween(text, after, caret - pair.size);
  }
  if (closesHere(text, caret, mark)) return editBetween(text, text, caret + mark.size);
  const word = wordAt(text, caret);
  if (word) {
    const result = toggleSegments(text, [word], kind);
    return editBetween(text, result.text, result.map(caret));
  }
  const after = text.slice(0, caret) + mark.marker + mark.marker + text.slice(caret);
  return editBetween(text, after, caret + mark.size);
}

export function toggleInline({ text, start, end }, kind) {
  const lines = splitLines(text);
  const fences = fenceMap(lines);
  if (start === end) {
    const index = lineAt(lines, start);
    const inPrefix = start - lines[index].start < prefixLength(lines[index].text);
    return fences[index] || inPrefix ? null : toggleAtCaret(text, start, kind);
  }
  const segments = segmentsBetween(text, start, end);
  if (!segments.length) return null;
  const result = toggleSegments(text, segments, kind);
  const cut = splitsRun(text, start) || splitsRun(text, end);
  const risky = !result.unwrap || cut || countFenced(result.text) !== countFenced(text);
  if (risky && !reverses(text, result, kind)) return null;
  return editBetween(text, result.text, result.start, result.end);
}

const splitsRun = (text, at) => DELIMITERS.includes(text[at] || " ") && text[at - 1] === text[at];

// Ditekan sekali lagi harus kembali persis; kalau tidak (mis. "~~" jadi pagar kode, atau pilihan
// memotong deretan penanda), lebih baik tidak berbuat apa-apa.
const countFenced = (text) => fenceMap(splitLines(text)).filter(Boolean).length;

function reverses(text, result, kind) {
  const again = (from) => {
    const segments = segmentsBetween(from.text, from.start, from.end);
    return segments.length ? toggleSegments(from.text, segments, kind) : null;
  };
  const back = again(result);
  if (back?.text !== text) return false;
  // Keadaan yang terulang persis menjamin ketukan seterusnya juga bolak-balik.
  const redo = again(back);
  return redo?.text === result.text && redo.start === result.start && redo.end === result.end;
}
