// Tombol Tab: melekukkan butir daftar, pindah sel tabel, dan spasi di blok kode.
import { cellRanges, editBetween, fenceMap, isBlank, isInsideFence } from "./source.js";
import { lineAt, parseLine, quoteDepth, rewriteLines, selectedRange } from "./source.js";
import { splitLines, tableAt } from "./source.js";
import { emptyRow } from "./keys.js";
import { renumber } from "./lists.js";

function tabInFence(state, lines, backwards) {
  const [first, last] = selectedRange(lines, state);
  if (!backwards && first === last) {
    const after = state.text.slice(0, state.start) + "  " + state.text.slice(state.end);
    return editBetween(state.text, after, state.start + 2);
  }
  const changes = new Map();
  for (let i = first; i <= last; i += 1) {
    const { quote } = parseLine(lines[i].text);
    const rest = lines[i].text.slice(quote.length);
    changes.set(i, quote + (backwards ? rest.replace(/^ {1,2}/, "") : "  " + rest));
  }
  return rewriteLines(state, lines, changes);
}

function tableCells(lines, table) {
  const cells = [];
  for (let i = table.first; i <= table.last; i += 1) {
    if (i === table.first + 1) continue;
    for (const { from, to } of cellRanges(lines[i].text)) {
      cells.push({ line: i, from: lines[i].start + from, to: lines[i].start + to });
    }
  }
  return cells;
}

function selectCell(text, { from, to }) {
  const raw = text.slice(from, to);
  const value = raw.trim();
  const start = from + (value ? raw.indexOf(value) : Math.min(1, raw.length));
  return editBetween(text, text, start, start + value.length);
}

// Sel di bawah kursor; di baris pemisah dianggap sel terakhir baris judul.
function currentCell(cells, index, offset) {
  const above = cells.filter((cell) => cell.line < index);
  const inLine = cells.filter((cell) => cell.line === index);
  if (!inLine.length) return above.length - 1;
  const passed = inLine.filter((cell) => cell.from <= offset).length;
  return above.length + Math.max(1, passed) - 1;
}

function tabInTable(state, lines, table, backwards) {
  const cells = tableCells(lines, table);
  const index = lineAt(lines, state.start);
  const current = currentCell(cells, index, state.start);
  const next = current + (backwards ? -1 : 1);
  if (next < 0) return null;
  if (next < cells.length) return selectCell(state.text, cells[next]);
  return addLastRow(state, lines, table);
}

function addLastRow(state, lines, table) {
  const row = emptyRow(lines[table.first].text);
  const { quote } = parseLine(row);
  const at = lines[table.last].end;
  const after = state.text.slice(0, at) + "\n" + row + state.text.slice(at);
  return editBetween(state.text, after, at + 1 + quote.length + 2);
}

// Butir sebelumnya pada tingkat yang sama.
function previousSibling(values, index) {
  const item = parseLine(values[index]);
  for (let i = index - 1; i >= 0; i -= 1) {
    const above = parseLine(values[i]);
    if (quoteDepth(above.quote) !== quoteDepth(item.quote)) return null;
    if (above.marker && above.indent.length === item.indent.length) return above;
    const outer = above.indent.length < item.indent.length;
    if (outer && !isBlank(above.marker + above.content)) return null;
  }
  return null;
}

function outdentWidth(values, index) {
  const item = parseLine(values[index]);
  for (let i = index - 1; i >= 0; i -= 1) {
    const above = parseLine(values[i]);
    if (above.marker && above.indent.length < item.indent.length) {
      return above.indent.length - item.indent.length;
    }
  }
  return -item.indent.length;
}

// Baris terakhir milik butir ini: anak-anak dan lanjutannya.
function endOfItem(values, index) {
  const depth = parseLine(values[index]).indent.length;
  let last = index;
  for (let i = index + 1; i < values.length; i += 1) {
    const parts = parseLine(values[i]);
    if (isBlank(values[i])) continue;
    if (parts.indent.length <= depth) break;
    last = i;
  }
  return last;
}

function tabInList(state, lines, backwards) {
  const values = lines.map((line) => line.text);
  const [first, lastSelected] = selectedRange(lines, state);
  const item = parseLine(values[first]);
  let delta;
  if (backwards) delta = outdentWidth(values, first);
  else {
    const sibling = previousSibling(values, first);
    delta = sibling ? sibling.indent.length + sibling.marker.length - item.indent.length : 0;
  }
  if (!delta) return null;
  let last = endOfItem(values, first);
  for (let i = last + 1; i <= lastSelected; i += 1) last = Math.max(last, endOfItem(values, i));
  const moved = values.map((value, i) => {
    if (i < first || i > last || isBlank(value)) return value;
    const { quote } = parseLine(value);
    const rest = value.slice(quote.length);
    return (
      quote +
      (delta > 0
        ? " ".repeat(delta) + rest
        : rest.replace(/^[ \t]*/, (space) => space.slice(-delta)))
    );
  });
  const result = renumber(moved, first, { restart: true });
  const changes = new Map(result.map((value, i) => [i, value]).filter(([i, v]) => v !== values[i]));
  return rewriteLines(state, lines, changes);
}

export function pressTab(state, backwards = false) {
  const lines = splitLines(state.text);
  const fences = fenceMap(lines);
  const index = lineAt(lines, state.start);
  if (fences[index]) {
    return isInsideFence(fences, index) ? tabInFence(state, lines, backwards) : null;
  }
  const table = tableAt(lines, fences, index);
  if (table) return tabInTable(state, lines, table, backwards);
  return parseLine(lines[index].text).marker ? tabInList(state, lines, backwards) : null;
}
