// Membaca tabel GFM: baris judul, baris perataan, lalu isinya.

import { blockStart, column, interrupts, isBlank } from "./lines.js";

const MAX_COLUMNS = 128;

/** Pecah baris tabel menjadi rentang sel dan posisi garis tegak. */
function splitRow(text) {
  const pipes = [];
  for (let index = text.indexOf("|"); index >= 0; index = text.indexOf("|", index + 1)) {
    if (text[index - 1] !== "\\") pipes.push(index);
  }
  const bounds = [-1, ...pipes, text.length];
  const cells = [];
  for (let index = 0; index + 1 < bounds.length; index += 1) {
    let from = bounds[index] + 1;
    let to = bounds[index + 1];
    while (from < to && (text[from] === " " || text[from] === "\t")) from += 1;
    while (to > from && (text[to - 1] === " " || text[to - 1] === "\t")) to -= 1;
    cells.push({ from, to, empty: from === to });
  }
  if (pipes.length && cells[0].empty) cells.shift();
  if (pipes.length && cells.at(-1)?.empty) cells.pop();
  return { cells, pipes };
}

function delimiterRow(view) {
  if (!view || view.lazy || blockStart(view.text) < 0 || !/[|:]/.test(view.text)) return null;
  if (!/^[ \t|:-]+$/.test(view.text)) return null;
  const { cells } = splitRow(view.text);
  const aligns = [];
  for (const cell of cells) {
    const mark = view.text.slice(cell.from, cell.to);
    if (!/^:?-+:?$/.test(mark)) return null;
    const right = mark.endsWith(":");
    if (mark.startsWith(":")) aligns.push(right ? "center" : "left");
    else aligns.push(right ? "right" : null);
  }
  return aligns.length ? aligns : null;
}

export function tableStart(views, index) {
  const header = views[index];
  if (blockStart(header.text) < 0) return null;
  const align = delimiterRow(views[index + 1]);
  if (!align || align.length > MAX_COLUMNS) return null;
  return splitRow(header.text).cells.length === align.length ? align : null;
}

function readRow(view, width, block) {
  const { cells, pipes } = splitRow(view.text);
  for (const pipe of pipes) {
    const at = column(view, pipe);
    block.marks.push({ line: view.line, from: at, to: at + 1, name: "table" });
  }
  return Array.from({ length: width }, (_, index) => {
    const cell = cells[index];
    if (!cell) return "";
    const text = view.text.slice(cell.from, cell.to);
    const from = column(view, cell.from);
    const segment = { line: view.line, from, to: from + text.length, at: 0 };
    block.units.push({ text, segments: [segment] });
    return text.replaceAll("\\|", "|");
  });
}

export function readTable(views, index, context, blocks) {
  const align = tableStart(views, index);
  if (!align) return 0;
  const block = { type: "table", align, head: [], rows: [], marks: [], units: [] };
  block.head = readRow(views[index], align.length, block);
  const divider = views[index + 1];
  const from = column(divider, divider.text.search(/[^ \t]/));
  const to = column(divider, divider.text.trimEnd().length);
  block.marks.push({ line: divider.line, from, to, name: "table" });
  let next = index + 2;
  while (next < views.length) {
    const { text } = views[next];
    if (isBlank(text) || blockStart(text) < 0 || interrupts(text, true)) break;
    block.rows.push(readRow(views[next], align.length, block));
    next += 1;
  }
  block.start = views[index].line;
  block.end = views[next - 1].line + 1;
  blocks.push(block);
  return next;
}
