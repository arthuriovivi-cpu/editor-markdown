// Tombol Enter dan Tab yang paham daftar, kutipan, tabel, dan blok kode.
import { cellRanges, editBetween, fenceMap, isBlank, isInsideFence } from "./source.js";
import { lineAt, parseLine, quoteDepth, splitLines, tableAt } from "./source.js";
import { renumber } from "./lists.js";

const replaceLines = (values, from, count, ...added) => values.toSpliced(from, count, ...added);
const offsetOf = (values, index) => values.slice(0, index).reduce((n, v) => n + v.length + 1, 0);

function editLines(text, values, line, column, length = 0) {
  const start = offsetOf(values, line) + column;
  return editBetween(text, values.join("\n"), start, start + length);
}

function enterInFence(state, line) {
  const { quote, indent } = parseLine(line.text);
  const column = state.start - line.start;
  const prefix = (quote + indent).slice(0, column);
  if (!prefix) return null;
  const after = state.text.slice(0, state.start) + "\n" + prefix + state.text.slice(state.start);
  return editBetween(state.text, after, state.start + 1 + prefix.length);
}

/** Baris tabel kosong selebar baris judulnya. */
export function emptyRow(value) {
  const { quote } = parseLine(value);
  const widths = cellRanges(value).map(({ from, to }) => Math.max(2, to - from));
  return quote + "|" + widths.map((width) => " ".repeat(width) + "|").join("");
}

const isEmptyRow = (value) =>
  cellRanges(value).every(({ from, to }) => isBlank(value.slice(from, to)));

function addRow(text, values, table, index) {
  const at = Math.max(index, table.first + 1) + 1;
  const row = emptyRow(values[table.first]);
  const column = parseLine(row).quote.length + 2;
  return editLines(text, replaceLines(values, at, 0, row), at, column);
}

function leaveTable(text, values, index) {
  const tail = values.slice(index + 1);
  const added = tail.length && !isBlank(tail[0]) ? ["", "", ""] : ["", ""];
  return editLines(text, replaceLines(values, index, 1, ...added), index + 1, 0);
}

function enterInTable(state, lines, table, index) {
  if (index === table.first && state.start === lines[index].start) return null;
  const values = lines.map((line) => line.text);
  if (index > table.first + 1 && isEmptyRow(values[index])) {
    return leaveTable(state.text, values, index);
  }
  return addRow(state.text, values, table, index);
}

// Butir induk: butir daftar di atas dengan lekukan lebih kecil.
function parentOf(values, index) {
  const item = parseLine(values[index]);
  for (let i = index - 1; i >= 0; i -= 1) {
    const above = parseLine(values[i]);
    if (quoteDepth(above.quote) !== quoteDepth(item.quote)) return null;
    if (above.marker && above.indent.length < item.indent.length) return { ...above, index: i };
    if (!above.marker && !above.indent && !isBlank(above.content)) return null;
  }
  return null;
}

function nextMarker(marker) {
  const ordered = /^(\d+)([.)])/.exec(marker);
  const spaced = /[ \t]$/.test(marker) ? marker : marker + " ";
  return ordered ? `${Number(ordered[1]) + 1}${ordered[2]} ` : spaced;
}

// Keluar dari daftar/kutipan: baris kosong pemisah agar ketikan tidak menempel ke blok di atas.
function leaveBlock(text, values, index, kept) {
  const above = index > 0 ? parseLine(values[index - 1]) : null;
  const sticks = above && (above.marker || above.quote) && !isBlank(above.content);
  const added = sticks ? [kept.trimEnd(), kept] : [kept];
  return editLines(
    text,
    replaceLines(values, index, 1, ...added),
    index + added.length - 1,
    kept.length,
  );
}

function enterOnEmptyItem(text, values, index) {
  const { quote } = parseLine(values[index]);
  const parent = parentOf(values, index);
  if (!parent) return leaveBlock(text, values, index, quote);
  const item = parseLine(values[index]);
  const task = item.task ? "[ ] " : "";
  const moved = quote + parent.indent + nextMarker(parent.marker) + task;
  const result = renumber(replaceLines(values, index, 1, moved), index);
  return editLines(text, result, index, result[index].length);
}

function enterInItem(state, lines, index) {
  const values = lines.map((line) => line.text);
  const value = values[index];
  const { quote, indent, marker, task, heading, content } = parseLine(value);
  if (isBlank(heading + content)) return enterOnEmptyItem(state.text, values, index);
  const column = state.start - lines[index].start;
  if (column < value.length - content.length) return null;
  const prefix = quote + indent + nextMarker(marker) + (task ? "[ ] " : "");
  const head = value.slice(0, column).trimEnd();
  const rest = value.slice(column).trimStart();
  const result = renumber(replaceLines(values, index, 1, head, prefix + rest), index + 1);
  return editLines(state.text, result, index + 1, prefix.length);
}

function enterInQuote(state, lines, index) {
  const values = lines.map((line) => line.text);
  const value = values[index];
  const { quote, indent, heading, content } = parseLine(value);
  if (isBlank(heading + content)) {
    const outer = quote.replace(/[ \t]{0,3}>[ \t]?$/, "");
    return leaveBlock(state.text, values, index, outer);
  }
  const column = state.start - lines[index].start;
  if (column < quote.length + indent.length) return null;
  const prefix = quote.trimEnd() + " ";
  const head = value.slice(0, column).trimEnd();
  const rest = value.slice(column).trimStart();
  const result = replaceLines(values, index, 1, head, prefix + rest);
  return editLines(state.text, result, index + 1, prefix.length);
}

export function pressEnter(state) {
  if (state.start !== state.end) return null;
  const lines = splitLines(state.text);
  const fences = fenceMap(lines);
  const index = lineAt(lines, state.start);
  if (fences[index]) {
    return isInsideFence(fences, index) ? enterInFence(state, lines[index]) : null;
  }
  const table = tableAt(lines, fences, index);
  if (table) return enterInTable(state, lines, table, index);
  const { quote, marker } = parseLine(lines[index].text);
  if (marker) return enterInItem(state, lines, index);
  return quote ? enterInQuote(state, lines, index) : null;
}
