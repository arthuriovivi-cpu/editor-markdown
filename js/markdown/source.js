// Lapisan berwarna di belakang textarea, dan daftar tanda yang aktif di posisi kursor.

import { escapeHtml } from "./entities.js";
import { tokenize } from "./highlight.js";
import { parseInline } from "./inline.js";

const CONTENT_CLASS = { image: "link" };

function addRange(lines, line, from, to, cls) {
  if (to > from) lines[line].push({ from, to, cls });
}

/** Petakan rentang di teks inline ke potongan-potongan baris sumber. */
function mapRange(segments, start, end, visit) {
  let low = 0;
  let high = segments.length - 1;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (segments[middle].at <= start) low = middle;
    else high = middle - 1;
  }
  for (let index = low; index < segments.length && segments[index].at < end; index += 1) {
    const { line, from, to, at } = segments[index];
    visit(line, from + Math.max(0, start - at), Math.min(to, from + end - at));
  }
}

function paintUnit(lines, unit, references) {
  const { segments } = unit;
  // Penekanan bersarang yang sangat panjang dibatasi agar pekerjaan tidak menjadi kuadratik.
  let budget = 4 * segments.length + 2000;
  for (const span of parseInline(unit.text, references).spans) {
    const content = CONTENT_CLASS[span.name] ?? span.name;
    if (span.content && budget > 0) {
      mapRange(segments, span.content[0], span.content[1], (line, from, to) => {
        budget -= 1;
        addRange(lines, line, from, to, `in in-${content}`);
      });
    }
    for (const [start, end] of span.marks) {
      mapRange(segments, start, end, (line, from, to) => {
        addRange(lines, line, from, to, `mark mark-${span.name}`);
      });
    }
    if (span.url) {
      mapRange(segments, span.url[0], span.url[1], (line, from, to) => {
        addRange(lines, line, from, to, "in in-url");
      });
    }
  }
}

function paintCode(lines, block) {
  const { code, langRange } = block;
  for (const { line, from, pad, length } of code) {
    addRange(lines, line, from, from + length - pad, "in in-code");
  }
  if (langRange) addRange(lines, langRange.line, langRange.from, langRange.to, "in in-lang");
  let row = 0;
  for (const [start, end, type] of tokenize(block.text, block.lang)) {
    while (row + 1 < code.length && code[row + 1].at <= start) row += 1;
    for (let index = row; index < code.length && code[index].at < end; index += 1) {
      const { line, from, pad, length, at } = code[index];
      const first = Math.max(0, start - at - pad);
      const last = Math.min(length - pad, end - at - pad);
      addRange(lines, line, from + first, from + last, `tok-${type}`);
    }
  }
}

function addOwn(lines, part) {
  for (const { line, from, to, name } of part.regions ?? []) {
    addRange(lines, line, from, to, `in in-${name}`);
  }
  for (const { line, from, to, name } of part.marks ?? []) {
    addRange(lines, line, from, to, `mark mark-${name}`);
  }
}

function paintBlock(lines, block, references) {
  addOwn(lines, block);
  if (block.type === "code") paintCode(lines, block);
  for (const unit of block.units ?? []) paintUnit(lines, unit, references);
  for (const child of block.blocks ?? []) paintBlock(lines, child, references);
  for (const item of block.items ?? []) {
    const { line, from, to, name } = item.mark;
    addRange(lines, line, from, to, `mark mark-${name}`);
    for (const child of item.blocks) paintBlock(lines, child, references);
  }
}

/** Susun rentang yang bersarang menjadi `<span>`; teksnya sama persis dengan baris sumber. */
function paintLine(source, ranges) {
  ranges.sort((a, b) => a.from - b.from || b.to - a.to);
  const open = [];
  let html = "";
  let done = 0;
  const writeTo = (end) => {
    if (end > done) html += escapeHtml(source.slice(done, end));
    done = Math.max(done, end);
  };
  const closeUntil = (position) => {
    while (open.length && open.at(-1) <= position) {
      writeTo(open.pop());
      html += "</span>";
    }
  };
  for (const { from, to, cls } of ranges) {
    closeUntil(from);
    writeTo(from);
    open.push(Math.min(to, open.at(-1) ?? source.length));
    html += `<span class="${cls}">`;
  }
  closeUntil(source.length);
  writeTo(source.length);
  return html;
}

export function paintSource(doc) {
  const lines = doc.lines.map(() => []);
  for (const block of doc.blocks) paintBlock(lines, block, doc.references);
  for (const definition of doc.definitions) addOwn(lines, definition);
  return lines.map((ranges, index) => paintLine(doc.lines[index], ranges));
}

function position(doc, offset) {
  const breaks = /\r\n|\r|\n/g;
  let line = 0;
  let start = 0;
  let found = breaks.exec(doc.text);
  while (found && found.index + found[0].length <= offset) {
    line += 1;
    start = found.index + found[0].length;
    found = breaks.exec(doc.text);
  }
  return { line, column: offset - start };
}

function covers(block, line) {
  return line >= block.start && line < block.end;
}

/** Tanda inline yang menyentuh kursor, dari yang paling luar. */
function inlineMarks(block, caret, references) {
  for (const unit of block.units ?? []) {
    const segment = unit.segments.find(
      ({ line, from, to }) => line === caret.line && caret.column >= from && caret.column <= to,
    );
    if (!segment) continue;
    const at = segment.at + caret.column - segment.from;
    const names = parseInline(unit.text, references)
      .spans.filter((span) => span.from <= at && at <= span.to)
      .sort((a, b) => a.from - b.from || b.to - a.to)
      .map((span) => span.name);
    if (names.length) return names;
  }
  return [];
}

function collectMarks(blocks, caret, references, found) {
  const block = blocks.find((candidate) => covers(candidate, caret.line));
  if (!block) return;
  if (block.type === "quote") {
    found.containers.push("quote");
    collectMarks(block.blocks, caret, references, found);
  } else if (block.type === "list") {
    const item = block.items.find((candidate) => covers(candidate, caret.line));
    if (!item) return;
    // Di daftar bersarang hanya jenis yang paling dalam yang dipakai.
    found.containers = found.containers.filter((name) => name === "quote");
    found.containers.push(item.mark.name);
    collectMarks(item.blocks, caret, references, found);
  } else {
    if (block.type !== "paragraph") found.own.push(block.type);
    found.own.push(...inlineMarks(block, caret, references));
  }
}

export function marksAt(doc, offset) {
  const found = { containers: [], own: [] };
  collectMarks(doc.blocks, position(doc, offset), doc.references, found);
  return [...new Set([...found.containers, ...found.own])];
}
