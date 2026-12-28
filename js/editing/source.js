// Pengetahuan sederhana per baris tentang teks Markdown, dan pembuat hasil edit.

const QUOTE = /^(?:[ \t]{0,3}>[ \t]?)*/;
const INDENT = /^[ \t]*/;
const MARKER = /^(?:[-*+]|\d{1,9}[.)])(?:[ \t]+|$)/;
const TASK = /^\[[ xX]\](?:[ \t]+|$)/;
const HEADING = /^#{1,6}(?:[ \t]+|$)/;
const FENCE = /^(`{3,}|~{3,})(.*)$/;

export function splitLines(text) {
  let start = 0;
  return text.split("\n").map((value) => {
    const line = { text: value, start, end: start + value.length };
    start = line.end + 1;
    return line;
  });
}

export function lineAt(lines, offset) {
  let low = 0;
  let high = lines.length - 1;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (lines[middle].start <= offset) low = middle;
    else high = middle - 1;
  }
  return low;
}

/** Baris pertama dan terakhir yang benar-benar tersentuh pilihan. */
export function selectedRange(lines, { start, end }) {
  const first = lineAt(lines, start);
  let last = lineAt(lines, end);
  if (last > first && lines[last].start === end) last -= 1;
  return [first, last];
}

// Garis pemisah seperti "* * *" tidak boleh dianggap butir daftar.
export function isRule(value) {
  const bare = value.replace(/[ \t]/g, "");
  return bare.length >= 3 && /^(?:-+|\*+|_+)$/.test(bare);
}

/** Memecah baris menjadi kutipan, lekukan, penanda daftar, kotak tugas, judul, dan isi. */
export function parseLine(value) {
  let rest = value;
  const take = (pattern) => {
    const found = pattern.exec(rest)?.[0] ?? "";
    rest = rest.slice(found.length);
    return found;
  };
  const quote = take(QUOTE);
  const indent = take(INDENT);
  const marker = isRule(rest) ? "" : take(MARKER);
  const task = marker ? take(TASK) : "";
  const heading = take(HEADING);
  return { quote, indent, marker, task, heading, content: rest };
}

export const prefixLength = (value) => value.length - parseLine(value).content.length;

export const quoteDepth = (quote) => quote.split(">").length - 1;

export const isBlank = (value) => value.trim() === "";

function openingFence(value) {
  const { quote, content, heading } = parseLine(value);
  const found = heading ? null : FENCE.exec(content);
  if (!found || (found[1][0] === "`" && found[2].includes("`"))) return null;
  return { marker: found[1], depth: quoteDepth(quote) };
}

function closesFence(value, fence) {
  const { quote, marker, content } = parseLine(value);
  const bare = content.trimEnd();
  if (marker || quoteDepth(quote) !== fence.depth || bare.length < fence.marker.length)
    return false;
  return bare === fence.marker[0].repeat(bare.length);
}

/** Untuk tiap baris: null, atau blok kode { open, close } yang memuatnya (close bisa null). */
export function fenceMap(lines) {
  const map = [];
  let fence = null;
  lines.forEach((line, index) => {
    if (fence) {
      map.push(fence);
      if (closesFence(line.text, fence)) {
        fence.close = index;
        fence = null;
      }
      return;
    }
    const opening = openingFence(line.text);
    fence = opening && { ...opening, open: index, close: null };
    map.push(fence);
  });
  return map;
}

/** Benar kalau baris berada di antara dua pagar, bukan pagarnya sendiri. */
export function isInsideFence(fences, index) {
  const fence = fences[index];
  return Boolean(fence) && fence.open !== index && fence.close !== index;
}

/** Posisi isi tiap sel sebuah baris tabel, dihitung dari awal baris. */
export function cellRanges(value) {
  const begin = parseLine(value).quote.length;
  const pipes = [];
  for (let i = begin; i < value.length; i += 1) {
    if (value[i] === "\\") i += 1;
    else if (value[i] === "|") pipes.push(i);
  }
  const edges = [begin - 1, ...pipes, value.length];
  const cells = edges.slice(1).map((to, i) => ({ from: edges[i] + 1, to }));
  if (isBlank(value.slice(cells[0].from, cells[0].to))) cells.shift();
  const last = cells.at(-1);
  if (last && pipes.length && isBlank(value.slice(last.from, last.to))) cells.pop();
  return cells;
}

function isDelimiterRow(value) {
  if (!value.includes("-") || !value.includes("|")) return false;
  const cells = cellRanges(value).map(({ from, to }) => value.slice(from, to).trim());
  return cells.length > 0 && cells.every((cell) => /^:?-+:?$/.test(cell));
}

/** Tabel yang memuat baris ini: { first, last }, atau null. */
export function tableAt(lines, fences, index) {
  const isRow = (i) => i >= 0 && i < lines.length && !fences[i] && lines[i].text.includes("|");
  if (!isRow(index)) return null;
  let top = index;
  while (isRow(top - 1)) top -= 1;
  let delimiter = top + 1;
  while (isRow(delimiter) && !isDelimiterRow(lines[delimiter].text)) delimiter += 1;
  if (!isRow(delimiter) || index < delimiter - 1) return null;
  let last = delimiter;
  while (isRow(last + 1)) last += 1;
  return { first: delimiter - 1, last };
}

const isLowSurrogate = (text, i) => (text.charCodeAt(i) & 0xfc00) === 0xdc00;

/** Edit sekecil mungkin yang mengubah `before` menjadi `after`, lalu memilih start..end. */
export function editBetween(before, after, start, end = start) {
  const limit = Math.min(before.length, after.length);
  let head = 0;
  while (head < limit && before[head] === after[head]) head += 1;
  let tail = 0;
  while (tail < limit - head && before.at(-1 - tail) === after.at(-1 - tail)) tail += 1;
  // Jangan membelah pasangan surogat (emoji).
  if (head && isLowSurrogate(before, head)) head -= 1;
  if (tail && isLowSurrogate(before, before.length - tail)) tail -= 1;
  const to = before.length - tail;
  return { from: head, to, insert: after.slice(head, after.length - tail), start, end };
}

/**
 * Mengganti beberapa baris sekaligus. Pilihan tetap menutupi isi yang sama walau awalan berubah.
 * `changes` adalah Map dari nomor baris ke teks barunya.
 */
export function rewriteLines(state, lines, changes) {
  const texts = lines.map((line, i) => changes.get(i) ?? line.text);
  const collapsed = state.start === state.end;
  const move = (offset, isStart) => {
    const index = lineAt(lines, offset);
    const old = lines[index].text;
    const next = texts[index];
    const column = offset - lines[index].start;
    const oldPrefix = prefixLength(old);
    const newPrefix = prefixLength(next);
    let moved = column;
    if (old !== next) {
      if (column >= oldPrefix) moved = column - oldPrefix + newPrefix;
      else if (collapsed || !isStart || column > 0) moved = newPrefix;
    }
    const lineStart = texts.slice(0, index).reduce((sum, value) => sum + value.length + 1, 0);
    return lineStart + Math.max(0, Math.min(moved, next.length));
  };
  const after = texts.join("\n");
  if (after === state.text) return null;
  return editBetween(state.text, after, move(state.start, true), move(state.end, false));
}
