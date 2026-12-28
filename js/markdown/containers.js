// Membaca blok wadah: kutipan dan daftar. Isinya dibaca lagi dengan pembaca blok biasa.

import {
  advance,
  column,
  indentOf,
  interrupts,
  isBlank,
  listMarker,
  quoteMarker,
  stripIndent,
  trackParagraph,
} from "./lines.js";

function isLazy(view, state) {
  return state.open && !isBlank(view.text) && (view.lazy || !interrupts(view.text, true));
}

function collectQuote(views, index, block) {
  const inner = [];
  const state = { open: false, fence: null };
  let next = index;
  for (; next < views.length; next += 1) {
    const view = views[next];
    const marker = view.lazy ? null : quoteMarker(view.text);
    let content;
    if (marker) {
      const at = column(view, marker.from);
      block.marks.push({ line: view.line, from: at, to: at + 1, name: "quote" });
      content = advance(view, marker.skip);
      const end = column(content, content.text.length);
      block.regions.push({ line: view.line, from: content.col, to: end, name: "quote" });
    } else if (isLazy(view, state)) {
      content = { ...view, lazy: true };
    } else {
      break;
    }
    inner.push(content);
    if (!content.lazy) trackParagraph(state, content.text);
  }
  return { inner, next };
}

function takeAlert(inner, block) {
  const first = inner[0];
  const match = /^[ \t]*(\[!(note|tip|important|warning|caution)\])[ \t]*$/i.exec(first.text);
  if (!match || !inner.slice(1).some((view) => !isBlank(view.text))) return null;
  const from = column(first, first.text.indexOf("["));
  block.marks.push({ line: first.line, from, to: from + match[1].length, name: "quote" });
  inner.shift();
  return match[2].toLowerCase();
}

export function readQuote(views, index, context, blocks, parse) {
  if (!quoteMarker(views[index].text)) return 0;
  const block = { type: "quote", alert: null, blocks: [], marks: [], regions: [] };
  const { inner, next } = collectQuote(views, index, block);
  if (context.depth === 0) block.alert = takeAlert(inner, block);
  block.blocks = parse(inner, { ...context, depth: context.depth + 1 });
  block.start = views[index].line;
  block.end = views[next - 1].line + 1;
  blocks.push(block);
  return next;
}

/** Kumpulkan baris milik satu item; `last` adalah baris berisi yang terakhir. */
function collectItem(views, index, marker, first) {
  const inner = [first];
  const state = { open: false, fence: null };
  trackParagraph(state, first.text);
  let last = index;
  for (let next = index + 1; next < views.length; next += 1) {
    const view = views[next];
    let content;
    if (isBlank(view.text)) {
      // Item yang dibuka baris kosong tidak boleh diteruskan setelah baris kosong lagi.
      if (marker.empty && last === index) break;
      content = stripIndent(view, marker.width);
    } else if (indentOf(view.text) >= marker.width) {
      content = stripIndent(view, marker.width);
      last = next;
    } else if (isLazy(view, state) && (view.lazy || !listMarker(view.text))) {
      content = { ...view, lazy: true };
      last = next;
    } else {
      break;
    }
    inner.push(content);
    if (!content.lazy) trackParagraph(state, content.text);
  }
  inner.length = last - index + 1;
  return { inner, last };
}

function readItem(views, index, marker, context, parse) {
  const view = views[index];
  let first = advance(view, marker.skip);
  const box = /^([ \t]*)\[([ xX])\](?=[ \t]|$)/.exec(first.text);
  const from = column(view, marker.from);
  let mark = { line: view.line, from, to: column(view, marker.end), name: "list" };
  if (marker.ordered) mark.name = "ordered";
  let task = null;
  if (box) {
    task = box[2] !== " ";
    mark = { line: view.line, from, to: column(first, box[0].length), name: "task" };
    const gap = first.text.length > box[0].length ? 1 : 0;
    first = advance(first, box[0].length + gap);
  }
  const { inner, last } = collectItem(views, index, marker, first);
  const blocks = parse(inner, { ...context, depth: context.depth + 1 });
  const item = { start: view.line, end: views[last].line + 1, task, blocks, mark };
  return { item, last };
}

function hasGap(blocks) {
  return blocks.some((block, index) => index > 0 && block.start > blocks[index - 1].end);
}

export function readList(views, index, context, blocks, parse) {
  const head = listMarker(views[index].text);
  if (!head) return 0;
  const list = { type: "list", ordered: head.ordered, first: head.number, tight: true, items: [] };
  let next = index;
  let end = index;
  let marker = head;
  while (marker && marker.ordered === head.ordered && marker.kind === head.kind) {
    const { item, last } = readItem(views, next, marker, context, parse);
    const separated = list.items.length > 0 && next > end;
    if (separated || hasGap(item.blocks)) list.tight = false;
    list.items.push(item);
    end = last + 1;
    next = end;
    while (next < views.length && isBlank(views[next].text)) next += 1;
    marker = next < views.length && !views[next].lazy ? listMarker(views[next].text) : null;
  }
  list.start = views[index].line;
  list.end = views[end - 1].line + 1;
  blocks.push(list);
  return end;
}
