// Kode sebaris dengan backtick.
import { editBetween, lineAt, prefixLength, splitLines } from "./source.js";
import { trimSegment, wordAt } from "./inline.js";

/** Semua potongan `kode` pada satu baris: { from, to, size }. */
export function codeSpans(value) {
  const runs = [...value.matchAll(/`+/g)];
  const spans = [];
  // Antrean per panjang supaya baris penuh backtick tetap diproses linear.
  const byLength = new Map();
  runs.forEach((run, i) => {
    const queue = byLength.get(run[0].length) ?? [];
    queue.push(i);
    byLength.set(run[0].length, queue);
  });
  const cursors = new Map();
  for (let i = 0; i < runs.length; i += 1) {
    const size = runs[i][0].length;
    const queue = byLength.get(size);
    let next = cursors.get(size) ?? 0;
    while (next < queue.length && queue[next] <= i) next += 1;
    cursors.set(size, next);
    if (next === queue.length) continue;
    const close = runs[queue[next]];
    spans.push({ from: runs[i].index, to: close.index + size, size });
    i = queue[next];
  }
  return spans;
}

function removeCode(text, from, to, size, start, end) {
  let body = text.slice(from + size, to - size);
  const padded = body.length > 2 && body.startsWith(" ") && body.endsWith(" ") && body.trim();
  if (padded) body = body.slice(1, -1);
  const skipped = size + (padded ? 1 : 0);
  const move = (offset) => from + Math.max(0, Math.min(offset - from - skipped, body.length));
  const after = text.slice(0, from) + body + text.slice(to);
  return editBetween(text, after, move(start), move(end));
}

function wrapCode(text, from, to, start, end) {
  const body = text.slice(from, to);
  const used = new Set((body.match(/`+/g) ?? []).map((run) => run.length));
  let size = 1;
  while (used.has(size)) size += 1;
  const ticks = "`".repeat(size);
  const pad = body.startsWith("`") || body.endsWith("`") ? " " : "";
  const after = text.slice(0, from) + ticks + pad + body + pad + ticks + text.slice(to);
  const move = (offset) => offset + size + pad.length;
  return editBetween(text, after, move(start), move(end));
}

/** Kode sebaris untuk pilihan atau kursor di satu baris yang tidak kosong. */
export function toggleCodeSpan({ text, start, end }) {
  const lines = splitLines(text);
  const line = lines[lineAt(lines, start)];
  const inside = codeSpans(line.text).find((span) => {
    const from = line.start + span.from;
    const to = line.start + span.to;
    return start === end ? start > from && start < to : start >= from && end <= to;
  });
  if (inside) {
    const { from, to, size } = inside;
    return removeCode(text, line.start + from, line.start + to, size, start, end);
  }
  if (start === end) {
    if (text[start - 1] === "`" && text[start] === "`") {
      return editBetween(text, text.slice(0, start - 1) + text.slice(start + 1), start - 1);
    }
    const word = wordAt(text, start);
    if (word) return wrapCode(text, word.from, word.to, start, start);
    return editBetween(text, text.slice(0, start) + "``" + text.slice(start), start + 1);
  }
  const from = Math.max(start, line.start + prefixLength(line.text));
  const segment = trimSegment(text, from, Math.max(from, end));
  if (segment.from >= segment.to) return null;
  return wrapCode(text, segment.from, segment.to, segment.from, segment.to);
}
