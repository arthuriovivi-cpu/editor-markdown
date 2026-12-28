// Satu-satunya pintu perintah sunting untuk antarmuka. Murni: tanpa DOM.
import { insertFence, insertRule, insertTable, removeFence, insertBlock } from "./blocks.js";
import { toggleCodeSpan } from "./code.js";
import { segmentsBetween, toggleInline, toggleSegments } from "./inline.js";
import { toggleHeading, toggleList, toggleQuote } from "./lines.js";
import { linkSnippet, toggleLink } from "./links.js";
import { editBetween, fenceMap, isBlank, lineAt, parseLine, splitLines } from "./source.js";

export { pressEnter } from "./keys.js";
export { wrapLink } from "./links.js";
export { moveLines, setCodeLanguage, toggleTask } from "./move.js";
export { pressTab } from "./tab.js";

function toggleCode(state, options) {
  const lines = splitLines(state.text);
  const first = lineAt(lines, state.start);
  const fence = fenceMap(lines)[first];
  const reach = fence?.close ?? lines.length - 1;
  if (fence && state.end <= lines[reach].end) return removeFence(state, fence);
  const severalLines = state.text.slice(state.start, state.end).includes("\n");
  if (severalLines || isBlank(lines[first].text)) return insertFence(state, options);
  return toggleCodeSpan(state);
}

const COMMANDS = {
  bold: (state) => toggleInline(state, "bold"),
  italic: (state) => toggleInline(state, "italic"),
  strike: (state) => toggleInline(state, "strike"),
  code: toggleCode,
  heading: toggleHeading,
  quote: toggleQuote,
  list: (state) => toggleList(state, "list"),
  ordered: (state) => toggleList(state, "ordered"),
  task: (state) => toggleList(state, "task"),
  link: (state, options) => toggleLink(state, "link", options),
  image: (state, options) => toggleLink(state, "image", options),
  table: insertTable,
  rule: insertRule,
};

/** Tombol toolbar. `state` = { text, start, end }; hasilnya edit atau null. */
export function applyMark(state, kind, options = {}) {
  return Object.hasOwn(COMMANDS, kind) ? COMMANDS[kind](state, options) : null;
}

// Kursor di ujung baris yang baru diubah.
function atLineEnd(text, edit, index) {
  if (!edit) return null;
  const after = text.slice(0, edit.from) + edit.insert + text.slice(edit.to);
  const { end } = splitLines(after)[index];
  return { ...edit, start: end, end };
}

function inlineOnLine(text, lines, index, kind, options) {
  const line = lines[index];
  const prefix = line.text.length - parseLine(line.text).content.length;
  const segments = segmentsBetween(text, line.start + prefix, line.end);
  if (!segments.length) return null;
  const { from } = segments[0];
  const { to } = segments.at(-1);
  if (kind === "code") {
    return atLineEnd(text, toggleCodeSpan({ text, start: from, end: to }), index);
  }
  if (kind === "link") {
    return atLineEnd(text, toggleLink({ text, start: from, end: to }, kind, options), index);
  }
  const result = toggleSegments(text, segments, kind);
  return atLineEnd(text, editBetween(text, result.text, result.start), index);
}

function blockAfterLine(text, lines, index, kind, options) {
  const caret = { text, start: lines[index].end, end: lines[index].end };
  if (kind === "rule") return insertRule(caret);
  if (kind === "image") {
    const image = linkSnippet("image", "", options);
    return insertBlock(text, index, [image.snippet], { line: 0, ...image });
  }
  return insertTable(caret, options);
}

/** "Jeli" dijatuhkan ke baris sumber `line` (mulai dari 0). */
export function applyMarkToLine(text, line, kind, options = {}) {
  const lines = splitLines(text);
  const target = lines[line];
  if (!target || !Object.hasOwn(COMMANDS, kind) || fenceMap(lines)[line]) return null;
  if (isBlank(target.text)) {
    return applyMark({ text, start: target.end, end: target.end }, kind, options);
  }
  if (["table", "image", "rule"].includes(kind)) {
    return blockAfterLine(text, lines, line, kind, options);
  }
  if (["bold", "italic", "strike", "code", "link"].includes(kind)) {
    return inlineOnLine(text, lines, line, kind, options);
  }
  const caret = { text, start: target.end, end: target.end };
  return atLineEnd(text, applyMark(caret, kind, options), line);
}
