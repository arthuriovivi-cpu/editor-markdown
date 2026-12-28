// Memecah teks Markdown menjadi blok, sekaligus mencatat letak setiap tanda di sumbernya.

import { readList, readQuote } from "./containers.js";
import {
  advance,
  atxHeading,
  blockStart,
  column,
  fenceCloses,
  fenceOpen,
  indentOf,
  interrupts,
  isBlank,
  isRule,
  makeView,
  opensComment,
  stripIndent,
} from "./lines.js";
import { readDefinition } from "./links.js";
import { readTable, tableStart } from "./table.js";
import { unescapeText } from "./entities.js";

// Wadah yang lebih dalam dari ini dibaca sebagai teks biasa agar tumpukan tidak meluap.
const MAX_DEPTH = 60;

function segmentFor(view, from, to, at) {
  return { line: view.line, from: column(view, from), to: column(view, to), at };
}

/** Gabungkan baris-baris teks menjadi satu teks inline beserta petanya ke sumber. */
function inlineUnit(views) {
  const segments = [];
  const parts = [];
  let at = 0;
  views.forEach((view, index) => {
    const from = view.text.search(/[^ \t]|$/);
    const to = index === views.length - 1 ? view.text.trimEnd().length : view.text.length;
    const part = view.text.slice(from, to);
    segments.push(segmentFor(view, from, to, at));
    parts.push(part);
    at += part.length + 1;
  });
  return { text: parts.join("\n"), segments };
}

function headingBlock(level, unit, marks) {
  const regions = unit.segments.map(({ line, from, to }) => ({ line, from, to, name: "heading" }));
  return { type: "heading", level, text: unit.text, marks, regions, units: [unit] };
}

function readHeading(views, index, context, blocks) {
  const view = views[index];
  const heading = atxHeading(view.text);
  if (!heading) return 0;
  const { text } = view;
  let from = heading.end;
  while (text[from] === " " || text[from] === "\t") from += 1;
  let to = Math.max(from, text.trimEnd().length);
  let hashes = to;
  while (hashes > from && text[hashes - 1] === "#") hashes -= 1;
  const closing = hashes < to && (hashes === from || /[ \t]/.test(text[hashes - 1]));
  const marks = [];
  const mark = (start, end) => {
    marks.push({
      line: view.line,
      from: column(view, start),
      to: column(view, end),
      name: "heading",
    });
  };
  mark(heading.end - heading.level, heading.end);
  if (closing) {
    mark(hashes, to);
    to = Math.max(from, text.slice(0, hashes).trimEnd().length);
  }
  const unit = { text: text.slice(from, to), segments: [segmentFor(view, from, to, 0)] };
  const block = headingBlock(heading.level, unit, marks);
  blocks.push({ ...block, start: view.line, end: view.line + 1 });
  return index + 1;
}

function readRule(views, index, context, blocks) {
  const view = views[index];
  if (!isRule(view.text)) return 0;
  const from = column(view, blockStart(view.text));
  const mark = {
    line: view.line,
    from,
    to: column(view, view.text.trimEnd().length),
    name: "rule",
  };
  blocks.push({ type: "rule", start: view.line, end: view.line + 1, marks: [mark] });
  return index + 1;
}

function codeBlock(info, lines) {
  let at = 0;
  const code = lines.map((view) => {
    const segment = { line: view.line, from: view.col, pad: view.pad, at };
    at += view.text.length + 1;
    return { ...segment, length: view.text.length };
  });
  const lang = info.split(/[ \t]/, 1)[0];
  const text = lines.map((view) => view.text).join("\n");
  return { type: "code", lang, info, text, closed: true, marks: [], code };
}

function readFence(views, index, context, blocks) {
  const opening = views[index];
  const fence = fenceOpen(opening.text);
  if (!fence) return 0;
  const lines = [];
  let next = index + 1;
  while (next < views.length && !fenceCloses(views[next].text, fence)) {
    lines.push(stripIndent(views[next], fence.indent));
    next += 1;
  }
  const rest = opening.text.slice(fence.end);
  const info = rest.trim();
  const block = codeBlock(unescapeText(info), lines);
  const mark = (view, from, length) => {
    const at = column(view, from);
    block.marks.push({ line: view.line, from: at, to: at + length, name: "code" });
  };
  mark(opening, fence.indent, fence.ticks.length);
  if (info) {
    const from = column(opening, fence.end + rest.search(/[^ \t]/));
    const length = info.split(/[ \t]/, 1)[0].length;
    block.langRange = { line: opening.line, from, to: from + length };
  }
  block.closed = next < views.length;
  if (block.closed) {
    const closing = views[next];
    mark(closing, closing.text.search(/[^ \t]/), closing.text.trim().length);
    next += 1;
  }
  blocks.push({ ...block, start: opening.line, end: views[next - 1].line + 1 });
  return next;
}

function readIndented(views, index, context, blocks) {
  if (views[index].lazy || indentOf(views[index].text) < 4) return 0;
  let last = index;
  for (let next = index + 1; next < views.length; next += 1) {
    if (isBlank(views[next].text)) continue;
    if (indentOf(views[next].text) < 4) break;
    last = next;
  }
  const lines = views.slice(index, last + 1).map((view) => stripIndent(view, 4));
  const block = codeBlock("", lines);
  blocks.push({ ...block, start: views[index].line, end: views[last].line + 1 });
  return last + 1;
}

function readComment(views, index, context) {
  if (!opensComment(views[index].text) || index >= context.unclosed.from) return 0;
  for (let next = index; next < views.length; next += 1) {
    const { text } = views[next];
    const close = text.indexOf("-->", next === index ? text.indexOf("<!--") + 2 : 0);
    if (close >= 0) return isBlank(text.slice(close + 3)) ? next + 1 : 0;
  }
  context.unclosed.from = index;
  return 0;
}

function underline(view) {
  if (view.lazy) return null;
  return /^ {0,3}(=+|-+)[ \t]*$/.exec(view.text);
}

function readParagraph(views, index, context, blocks) {
  let next = index + 1;
  let setext = null;
  for (; next < views.length; next += 1) {
    const view = views[next];
    if (view.lazy) continue;
    if (isBlank(view.text)) break;
    setext = underline(view);
    if (setext || interrupts(view.text, false) || tableStart(views, next)) break;
  }
  const unit = inlineUnit(views.slice(index, next));
  const start = views[index].line;
  if (!setext) {
    const end = views[next - 1].line + 1;
    blocks.push({ type: "paragraph", text: unit.text, start, end, units: [unit] });
    return next;
  }
  const view = views[next];
  const from = column(view, view.text.search(/[=-]/));
  const mark = { line: view.line, from, to: from + setext[1].length, name: "heading" };
  const block = headingBlock(setext[1][0] === "=" ? 1 : 2, unit, [mark]);
  blocks.push({ ...block, start, end: view.line + 1 });
  return next + 1;
}

function readReference(views, index, context) {
  const found = readDefinition(views, index);
  if (!found) return 0;
  if (!context.references.has(found.label)) {
    context.references.set(found.label, { href: found.href, title: found.title });
  }
  const view = views[index];
  const open = view.text.indexOf("[");
  const close = found.labelEnd;
  const mark = (from, to) => ({
    line: view.line,
    from: column(view, from),
    to: column(view, to),
    name: "link",
  });
  context.definitions.push({ marks: [mark(open, open + 1), mark(close, close + 2)] });
  const url = advance(views[found.urlLine], found.urlFrom);
  context.definitions.push({
    regions: [{ line: url.line, from: url.col, to: url.col + found.urlLength, name: "url" }],
  });
  return found.next;
}

const CONTAINERS = [readQuote, readList];
const LEAVES = [readFence, readHeading, readRule];

function readBlock(views, index, context, blocks) {
  const view = views[index];
  if (indentOf(view.text) >= 4) {
    return (
      readIndented(views, index, context, blocks) || readParagraph(views, index, context, blocks)
    );
  }
  if (!view.lazy) {
    for (const reader of LEAVES) {
      const next = reader(views, index, context, blocks);
      if (next) return next;
    }
    if (context.depth < MAX_DEPTH) {
      for (const reader of CONTAINERS) {
        const next = reader(views, index, context, blocks, parse);
        if (next) return next;
      }
    }
    const next =
      readComment(views, index, context) ||
      readReference(views, index, context) ||
      readTable(views, index, context, blocks);
    if (next) return next;
  }
  return readParagraph(views, index, context, blocks);
}

function parse(views, context) {
  const blocks = [];
  const inner = { ...context, unclosed: { from: Infinity } };
  let index = 0;
  while (index < views.length) {
    index = isBlank(views[index].text) ? index + 1 : readBlock(views, index, inner, blocks);
  }
  return blocks;
}

/**
 * Baca seluruh dokumen.
 * Hasil: `{ text, lines, blocks, references }`; nomor baris mulai dari 0 dan `end` tidak termasuk.
 */
export function read(text) {
  const source = String(text ?? "");
  const lines = source.split(/\r\n|\r|\n/);
  const context = { depth: 0, references: new Map(), definitions: [] };
  const blocks = parse(
    lines.map((line, index) => makeView(index, line)),
    context,
  );
  const { references, definitions } = context;
  return { text: source, lines, blocks, references, definitions };
}
