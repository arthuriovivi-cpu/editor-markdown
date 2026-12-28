// Memindahkan blok, mencentang tugas, dan mengganti bahasa blok kode.
import { editBetween, fenceMap, isBlank, parseLine, splitLines } from "./source.js";
import { listStart, renumber } from "./lists.js";

const offsetOf = (values, index) => values.slice(0, index).reduce((n, v) => n + v.length + 1, 0);

const isListLine = (value = "") => {
  const { marker, indent, content } = parseLine(value);
  return Boolean(marker) || (indent.length > 1 && content !== "");
};

// Jumlah baris sampai baris berisi yang terakhir.
function endOfContent(values) {
  let to = values.length;
  while (to > 0 && isBlank(values[to - 1])) to -= 1;
  return to;
}

function trimBlank(values) {
  const trimmed = values.slice(0, endOfContent(values));
  const from = trimmed.findIndex((value) => !isBlank(value));
  return trimmed.slice(Math.max(0, from));
}

// Sambung dua bagian; baris kosong hanya dilewati antar butir satu daftar.
function glue(head, tail, tight) {
  let end = head.length;
  while (end > 0 && isBlank(head[end - 1])) end -= 1;
  let begin = 0;
  while (begin < tail.length && isBlank(tail[begin])) begin += 1;
  const above = head.slice(0, end);
  const below = tail.slice(begin);
  if (!above.length || !below.length) return [...above, ...below];
  const together = tight && isListLine(above.at(-1)) && isListLine(below[0]);
  return [...above, ...(together ? [] : [""]), ...below];
}

// Butir yang menempel pada butir lain dipindah sebagai butir, bukan sebagai daftar sendiri.
function isListItemMove(values, from, to) {
  if (!parseLine(values[from]).marker) return false;
  return isListLine(values[from - 1]) || isListLine(values[to]);
}

export function moveLines(text, from, to, before) {
  const values = splitLines(text).map((line) => line.text);
  const valid = from >= 0 && from < to && to <= values.length;
  if (!valid || before < 0 || before > values.length || (before >= from && before <= to))
    return null;
  const block = trimBlank(values.slice(from, to));
  if (!block.length) return null;
  const tight = isListItemMove(values, from, to);
  const rest = glue(values.slice(0, from), values.slice(to), tight);
  // Posisi tujuan di dalam `rest`: hitung baris berisi yang ada di atas `before`.
  const filled = (list) => list.filter((value) => !isBlank(value)).length;
  let wanted = filled(values.slice(0, before)) - (before > from ? filled(block) : 0);
  let at = 0;
  while (at < rest.length && wanted > 0) {
    if (!isBlank(rest[at])) wanted -= 1;
    at += 1;
  }
  const head = glue(rest.slice(0, at), block, tight);
  let result = glue(head, rest.slice(at), tight);
  const blockStart = head.length - block.length;
  if (tight && parseLine(block[0]).marker) {
    result = keepNumbering(values, from, result, blockStart);
  }
  const trailing = /\n*$/.exec(text)[0];
  const after = result.slice(0, endOfContent(result)).join("\n") + trailing;
  if (after === text) return null;
  const caret = offsetOf(result, blockStart) + result[blockStart].length;
  return editBetween(text, after, caret);
}

// Nomor awal daftar tetap, sisanya diurutkan lagi.
function keepNumbering(before, from, result, at) {
  const first = parseLine(before[listStart(before, from)]).marker;
  const start = listStart(result, at);
  const parts = parseLine(result[start]);
  if (!/^\d/.test(first) || !/^\d/.test(parts.marker)) return renumber(result, at);
  const marker = parts.marker.replace(/^\d+/, String(parseInt(first, 10)));
  const head = parts.quote + parts.indent;
  const fixed = result.with(
    start,
    head + marker + result[start].slice(head.length + parts.marker.length),
  );
  return renumber(fixed, start);
}

function replaceLine(text, line, value) {
  const end = line.start + value.length;
  const after = text.slice(0, line.start) + value + text.slice(line.end);
  return editBetween(text, after, end);
}

export function toggleTask(text, index) {
  const lines = splitLines(text);
  const line = lines[index];
  if (!line || fenceMap(lines)[index]) return null;
  const { quote, indent, marker, task } = parseLine(line.text);
  if (!task) return null;
  const at = quote.length + indent.length + marker.length + 1;
  const next = line.text[at] === " " ? "x" : " ";
  return replaceLine(text, line, line.text.slice(0, at) + next + line.text.slice(at + 1));
}

export function setCodeLanguage(text, index, language) {
  const lines = splitLines(text);
  const line = lines[index];
  if (!line || fenceMap(lines)[index]?.open !== index) return null;
  const word = String(language ?? "").replace(/[\s`]/g, "");
  const found = /^(.*?(?:`{3,}|~{3,}))[ \t]*([^ \t]*)(.*)$/.exec(line.text);
  if (!found || found[2] === word) return null;
  const rest = word ? found[3] : "";
  return replaceLine(text, line, found[1] + word + rest);
}
