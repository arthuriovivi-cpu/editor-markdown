// Penanda per baris: judul, kutipan, dan tiga jenis daftar.
import {
  fenceMap,
  isBlank,
  parseLine,
  rewriteLines,
  selectedRange,
  splitLines,
  tableAt,
} from "./source.js";

const compose = ({ quote, indent, marker, task, heading, content }) =>
  quote + indent + marker + task + heading + content;

// Penanda yang baru dipasang butuh spasi di depan isinya.
const spaced = (prefix) => (prefix && !/[ \t]$/.test(prefix) ? prefix + " " : prefix);

export function listType({ marker, task }) {
  if (!marker) return null;
  if (task) return "task";
  return /^\d/.test(marker) ? "ordered" : "list";
}

// Baris yang dikenai perintah: baris kosong hanya ikut kalau ia satu-satunya.
function targets(state, lines, allowed) {
  const fences = fenceMap(lines);
  const [first, last] = selectedRange(lines, state);
  const indexes = [];
  for (let i = first; i <= last; i += 1) {
    if (allowed(fences, i) && (first === last || !isBlank(lines[i].text))) indexes.push(i);
  }
  return indexes;
}

const outsideBlocks = (lines) => (fences, i) => !fences[i] && !tableAt(lines, fences, i);

function change(state, lines, indexes, rewrite) {
  const changes = new Map(indexes.map((i) => [i, compose(rewrite(parseLine(lines[i].text), i))]));
  return rewriteLines(state, lines, changes);
}

const levelOf = (value) => parseLine(value).heading.trim().length;

export function toggleHeading(state, options = {}) {
  const lines = splitLines(state.text);
  const indexes = targets(state, lines, outsideBlocks(lines));
  if (!indexes.length) return null;
  const current = levelOf(lines[indexes[0]].text);
  let level = current >= 3 ? 0 : current + 1;
  if (options.level) {
    const wanted = Math.min(6, Math.max(1, options.level));
    level = indexes.every((i) => levelOf(lines[i].text) === wanted) ? 0 : wanted;
  }
  return change(state, lines, indexes, (parts) => {
    const marker = spaced(parts.marker);
    const task = spaced(parts.task);
    return { ...parts, marker, task, heading: level ? "#".repeat(level) + " " : "" };
  });
}

export function toggleQuote(state) {
  const lines = splitLines(state.text);
  const fences = fenceMap(lines);
  const [first, last] = selectedRange(lines, state);
  const indexes = Array.from({ length: last - first + 1 }, (_, i) => first + i);
  if (indexes.every((i) => fences[i] && fences[i].open < first && fences[i].close !== last)) {
    return null;
  }
  const quoted = indexes.every((i) => isBlank(lines[i].text) || parseLine(lines[i].text).quote);
  const remove = quoted && indexes.some((i) => parseLine(lines[i].text).quote);
  const changes = new Map();
  for (const i of indexes) {
    const value = lines[i].text;
    if (remove) changes.set(i, value.replace(/^[ \t]{0,3}>[ \t]?/, ""));
    else if (!parseLine(value).quote) {
      changes.set(i, isBlank(value) && first !== last ? ">" : "> " + value);
    }
  }
  return rewriteLines(state, lines, changes);
}

// Nomor lanjutan dari butir bernomor tepat di atas pilihan.
function numberAbove(lines, index) {
  const above = index > 0 ? parseLine(lines[index - 1].text) : null;
  if (!above || !/^\d/.test(above.marker)) return [];
  return [{ indent: above.indent.length, count: parseInt(above.marker, 10) }];
}

function nextNumber(stack, indent) {
  while (stack.length && stack.at(-1).indent > indent) stack.pop();
  if (stack.at(-1)?.indent !== indent) stack.push({ indent, count: 0 });
  stack.at(-1).count += 1;
  return stack.at(-1).count;
}

export function toggleList(state, kind) {
  const lines = splitLines(state.text);
  const indexes = targets(state, lines, outsideBlocks(lines));
  if (!indexes.length) return null;
  const remove = indexes.every((i) => listType(parseLine(lines[i].text)) === kind);
  const stack = numberAbove(lines, indexes[0]);
  return change(state, lines, indexes, (parts) => {
    if (remove) return { ...parts, marker: "", task: "" };
    if (kind === "ordered") {
      const number = nextNumber(stack, parts.indent.length);
      return { ...parts, marker: `${number}. `, task: "" };
    }
    const task = kind === "task" ? "[ ] " : "";
    return { ...parts, marker: "- ", task };
  });
}
