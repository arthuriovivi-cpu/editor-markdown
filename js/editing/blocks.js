// Penanda blok: pagar kode, tabel, garis pemisah, dan sisipan blok baru.
import {
  editBetween,
  fenceMap,
  isBlank,
  lineAt,
  selectedRange,
  splitLines,
  tableAt,
} from "./source.js";

const join = (lines) => lines.map((line) => line.text ?? line).join("\n");
const offsetOf = (values, index) => values.slice(0, index).reduce((n, v) => n + v.length + 1, 0);

/**
 * Menaruh `block` sebagai blok sendiri: menggantikan baris kosong, atau sesudah paragraf `index`.
 * Pilihan { line, start, end } dihitung di dalam blok.
 */
export function insertBlock(text, index, block, selection) {
  const values = splitLines(text).map((line) => line.text);
  let at = index;
  let removed = 1;
  if (!isBlank(values[index])) {
    while (at < values.length && !isBlank(values[at])) at += 1;
    removed = 0;
  }
  const head = values.slice(0, at);
  if (head.length && !isBlank(head.at(-1))) head.push("");
  let tail = values.slice(at + removed);
  if (tail.length && !isBlank(tail[0])) tail = ["", ...tail];
  const result = [...head, ...block, ...tail];
  const lineStart = offsetOf(result, head.length + selection.line);
  const after = result.join("\n");
  return editBetween(text, after, lineStart + selection.start, lineStart + selection.end);
}

// Bisa menyisipkan blok di sini? Tidak di dalam kode.
function insertionLine(state) {
  const lines = splitLines(state.text);
  const index = lineAt(lines, state.end);
  return fenceMap(lines)[index] ? null : index;
}

const clamp = (value, low, high) => Math.min(high, Math.max(low, Math.trunc(value) || low));

export function insertTable(state, options = {}) {
  const lines = splitLines(state.text);
  const index = insertionLine(state);
  if (index === null || tableAt(lines, fenceMap(lines), index)) return null;
  const cols = clamp(options.cols ?? 3, 1, 20);
  const rows = clamp(options.rows ?? 2, 0, 50);
  const headers = Array.from({ length: cols }, (_, i) => `Kolom ${i + 1}`);
  const row = (cells) => `| ${cells.join(" | ")} |`;
  const block = [
    row(headers),
    row(headers.map((header) => "-".repeat(header.length))),
    ...Array.from({ length: rows }, () => row(headers.map((header) => " ".repeat(header.length)))),
  ];
  return insertBlock(state.text, index, block, { line: 0, start: 2, end: 2 + headers[0].length });
}

export function insertRule(state) {
  const index = insertionLine(state);
  if (index === null) return null;
  const edit = insertBlock(state.text, index, ["---"], { line: 0, start: 3, end: 3 });
  const inserted = state.text.slice(0, edit.from) + edit.insert + state.text.slice(edit.to);
  const rest = inserted.slice(edit.start).replace(/^\n+/, "");
  // Kursor di baris kosong sendiri, tetap terpisah dari isi sesudahnya.
  const after = inserted.slice(0, edit.start) + (rest ? "\n\n\n" + rest : "\n");
  return editBetween(state.text, after, edit.start + 1);
}

/** Melepas pagar pembuka dan penutup blok kode yang memuat kursor. */
export function removeFence(state, fence) {
  const lines = splitLines(state.text);
  const edges = [fence.open, fence.close];
  const kept = lines.filter((_, i) => !edges.includes(i));
  const move = (offset) => {
    const dropped = edges
      .filter((i) => i !== null && lines[i].start < offset)
      .reduce((n, i) => n + Math.min(offset - lines[i].start, lines[i].text.length + 1), 0);
    return Math.min(offset - dropped, join(kept).length);
  };
  return editBetween(state.text, join(kept), move(state.start), move(state.end));
}

/** Membungkus baris-baris terpilih (atau baris kosong) dengan pagar kode. */
export function insertFence(state, options = {}) {
  const lines = splitLines(state.text);
  const [first, last] = selectedRange(lines, state);
  const values = lines.map((line) => line.text);
  const body = values.slice(first, last + 1);
  const longest = Math.max(2, ...body.map((v) => /^\s*(`*)/.exec(v)[1].length));
  const ticks = "`".repeat(longest + 1);
  const language = String(options.language ?? "").replace(/[\s`]/g, "");
  const head = values.slice(0, first);
  if (head.length && !isBlank(head.at(-1))) head.push("");
  let tail = values.slice(last + 1);
  if (tail.length && !isBlank(tail[0])) tail = ["", ...tail];
  const result = [...head, ticks + language, ...body, ticks, ...tail];
  const after = result.join("\n");
  const bodyStart = offsetOf(result, head.length + 1);
  const move = (offset) => {
    const inside = Math.max(0, offset - lines[first].start);
    return bodyStart + Math.min(inside, join(body).length);
  };
  return editBetween(state.text, after, move(state.start), move(state.end));
}
