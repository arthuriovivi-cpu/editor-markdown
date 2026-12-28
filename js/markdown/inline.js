// Membaca tanda di dalam baris teks menjadi token, lalu mengubah token menjadi HTML atau teks polos.

import { pairDelimiters } from "./emphasis.js";
import { entityAt, PUNCTUATION } from "./entities.js";
import { safeUrl } from "./links.js";
import { closeBracket } from "./brackets.js";
import { tokensToHtml, tokenText } from "./inline-html.js";

const SPECIAL = /[\\`*_~[\]!<&\n]|https?:\/\/|www\./g;
const HTML_TAG = /<(\/?)(kbd|sub|sup|mark|u)>/y;
const BREAK_TAG = /<br ?\/?>/y;
const ANGLE_URL = /<((?:https?|mailto|tel):[^\s<>]*)>/iy;
const ANGLE_EMAIL = /<([a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+)>/iy;
const SPACE = /\s/u;
const SYMBOL = /[\p{P}\p{S}]/u;

function sticky(regex, text, index) {
  regex.lastIndex = index;
  return regex.exec(text);
}

function charBefore(text, index) {
  if (index <= 0) return " ";
  const code = text.charCodeAt(index - 1);
  return code >= 0xdc00 && code <= 0xdfff && index > 1
    ? text.slice(index - 2, index)
    : text[index - 1];
}

function charAfter(text, index) {
  return index < text.length ? String.fromCodePoint(text.codePointAt(index)) : " ";
}

export function addText(state, value, start, end) {
  if (value) state.tokens.push({ type: "text", value, start, end });
}

function delimiter(state, index) {
  const { text } = state;
  const ch = text[index];
  let end = index + 1;
  while (text[end] === ch) end += 1;
  const before = charBefore(text, index);
  const after = charAfter(text, end);
  const beforeSpace = SPACE.test(before);
  const afterSpace = SPACE.test(after);
  const beforeSymbol = SYMBOL.test(before);
  const afterSymbol = SYMBOL.test(after);
  const left = !afterSpace && (!afterSymbol || beforeSpace || beforeSymbol);
  const right = !beforeSpace && (!beforeSymbol || afterSpace || afterSymbol);
  let canOpen = left;
  let canClose = right;
  if (ch === "_") {
    canOpen = left && (!right || beforeSymbol);
    canClose = right && (!left || afterSymbol);
  }
  const length = end - index;
  if (ch === "~" && length > 2) canOpen = canClose = false;
  const token = { type: "delim", ch, start: index, end, left: index, right: end };
  Object.assign(token, { length, canOpen, canClose, opens: [], closes: [] });
  state.tokens.push(token);
  if (canOpen || canClose) state.delimiters.push(token);
  return end;
}

/** Letak semua deret backtick menurut panjangnya, dihitung sekali per teks. */
function tickRuns(text) {
  const runs = new Map();
  for (const found of text.matchAll(/`+/g)) {
    const list = runs.get(found[0].length) ?? { at: [], next: 0 };
    list.at.push(found.index);
    runs.set(found[0].length, list);
  }
  return runs;
}

function codeSpan(state, index) {
  const { text } = state;
  let open = index + 1;
  while (text[open] === "`") open += 1;
  const length = open - index;
  state.runs ??= tickRuns(text);
  const list = state.runs.get(length);
  while (list && list.next < list.at.length && list.at[list.next] < open) list.next += 1;
  const close = list?.at[list.next];
  if (close === undefined) {
    addText(state, text.slice(index, open), index, open);
    return open;
  }
  let value = text.slice(open, close).replaceAll("\n", " ");
  if (value.startsWith(" ") && value.endsWith(" ") && /[^ ]/.test(value)) {
    value = value.slice(1, -1);
  }
  const end = close + length;
  state.tokens.push({ type: "code", value, start: index, end });
  state.spans.push({
    name: "code",
    from: index,
    to: end,
    marks: [
      [index, open],
      [close, end],
    ],
    content: [open, close],
  });
  return end;
}

function addAutolink(state, start, end, urlStart, urlEnd, prefix) {
  const value = state.text.slice(urlStart, urlEnd);
  const href = safeUrl(prefix + value, false);
  if (href === null) return false;
  const marks =
    start < urlStart
      ? [
          [start, urlStart],
          [urlEnd, end],
        ]
      : [];
  const span = { name: "link", from: start, to: end, marks, url: [urlStart, urlEnd] };
  state.tokens.push({ type: "auto", href, value, start, end, span });
  state.spans.push(span);
  return true;
}

/** Buang tanda baca di ujung alamat polos, seperti yang dilakukan GitHub. */
function trimUrl(text, start, end) {
  let opens = 0;
  let closes = 0;
  for (let index = start; index < end; index += 1) {
    if (text[index] === "(") opens += 1;
    if (text[index] === ")") closes += 1;
  }
  let stop = end;
  while (stop > start) {
    const char = text[stop - 1];
    if (char === ")" && closes > opens) closes -= 1;
    else if (char === ";") {
      let name = stop - 2;
      while (name > start && /[a-z0-9]/i.test(text[name])) name -= 1;
      if (text[name] === "&" && name < stop - 2) stop = name + 1;
    } else if (!"?!.,:*_~'\"".includes(char)) break;
    stop -= 1;
  }
  return stop;
}

function bareUrl(state, index, found) {
  const { text } = state;
  const boundary = index === 0 || /[\s*_~(]/.test(text[index - 1]);
  const host = index + found.length;
  if (boundary && /[\p{L}\p{N}]/u.test(text[host] ?? "")) {
    const rest = sticky(/[^\s<]*/y, text, index)[0];
    const end = trimUrl(text, index, index + rest.length);
    const prefix = found === "www." ? "http://" : "";
    if (end > host && addAutolink(state, index, end, index, end, prefix)) return end;
  }
  addText(state, found, index, host);
  return host;
}

function htmlTag(state, index, match) {
  const [whole, slash, name] = match;
  const token = { type: "tag", name, closing: !!slash, paired: false, raw: whole };
  Object.assign(token, { start: index, end: index + whole.length });
  state.tokens.push(token);
  const open = state.openTags.get(name) ?? 0;
  if (!slash) {
    const { length: delimiters } = state.delimiters;
    state.tags.push({ token, delimiters, brackets: state.brackets.length });
    state.openTags.set(name, open + 1);
  } else if (open > 0) {
    let entry;
    do {
      entry = state.tags.pop();
      state.openTags.set(entry.token.name, state.openTags.get(entry.token.name) - 1);
    } while (entry.token.name !== name);
    entry.token.paired = token.paired = true;
    pairDelimiters(state.delimiters.splice(entry.delimiters), state.spans);
    state.brackets.length = Math.min(state.brackets.length, entry.brackets);
  }
  return token.end;
}

function comment(state, index) {
  const { text } = state;
  if (!text.startsWith("<!--", index) || state.noComment) return 0;
  const close = text.indexOf("-->", index + 2);
  if (close < 0) {
    state.noComment = true;
    return 0;
  }
  state.tokens.push({ type: "comment", start: index, end: close + 3 });
  return close + 3;
}

function angle(state, index) {
  const { text } = state;
  const end = comment(state, index);
  if (end) return end;
  const url = sticky(ANGLE_URL, text, index);
  const email = url ? null : sticky(ANGLE_EMAIL, text, index);
  const link = url ?? email;
  if (link) {
    const stop = index + link[0].length;
    const prefix = email ? "mailto:" : "";
    if (addAutolink(state, index, stop, index + 1, stop - 1, prefix)) return stop;
  }
  const tag = sticky(HTML_TAG, text, index);
  if (tag) return htmlTag(state, index, tag);
  const br = sticky(BREAK_TAG, text, index);
  if (br) {
    state.tokens.push({ type: "br", start: index, end: index + br[0].length });
    return index + br[0].length;
  }
  addText(state, "<", index, index + 1);
  return index + 1;
}

function lineBreak(state, index) {
  const { text, tokens } = state;
  let spaces = index;
  while (text[spaces - 1] === " ") spaces -= 1;
  const last = tokens.at(-1);
  if (last?.type === "text") last.value = last.value.replace(/ +$/, "");
  const type = index - spaces >= 2 ? "br" : "soft";
  tokens.push({ type, start: index, end: index + 1 });
  let next = index + 1;
  while (text[next] === " ") next += 1;
  return next;
}

function backslash(state, index) {
  const next = state.text[index + 1] ?? "";
  if (next === "\n") {
    state.tokens.push({ type: "br", start: index, end: index + 2 });
    return index + 2;
  }
  const escapes = PUNCTUATION.test(next);
  addText(state, escapes ? next : "\\", index, index + (escapes ? 2 : 1));
  return index + (escapes ? 2 : 1);
}

function openBracket(state, index, image) {
  const end = index + (image ? 2 : 1);
  const token = { type: "text", value: state.text.slice(index, end), start: index, end };
  const { length: delimiters } = state.delimiters;
  state.brackets.push({
    token,
    image,
    at: state.tokens.length,
    delimiters,
    tags: state.tags.length,
  });
  state.tokens.push(token);
  return end;
}

function special(state, index, found) {
  if (found.length > 1) return bareUrl(state, index, found);
  if (found === "\\") return backslash(state, index);
  if (found === "`") return codeSpan(state, index);
  if (found === "*" || found === "_" || found === "~") return delimiter(state, index);
  if (found === "[") return openBracket(state, index, false);
  if (found === "!" && state.text[index + 1] === "[") return openBracket(state, index, true);
  if (found === "]") return closeBracket(state, index);
  if (found === "<") return angle(state, index);
  if (found === "\n") return lineBreak(state, index);
  const entity = found === "&" ? entityAt(state.text, index) : null;
  addText(state, entity ? entity.value : found, index, entity ? entity.end : index + 1);
  return entity ? entity.end : index + 1;
}

/**
 * Baca teks inline. `spans` berisi setiap tanda yang berhasil berpasangan:
 * `{ name, from, to, marks, content?, url? }` dengan posisi di dalam `text`.
 */
export function parseInline(text, references = new Map()) {
  const state = { text, references, tokens: [], spans: [], delimiters: [], brackets: [] };
  Object.assign(state, { tags: [], openTags: new Map(), linkFloor: 0, autoFrom: 0 });
  let index = 0;
  while (index < text.length) {
    SPECIAL.lastIndex = index;
    const match = SPECIAL.exec(text);
    const stop = match ? match.index : text.length;
    addText(state, text.slice(index, stop), index, stop);
    index = match ? special(state, stop, match[0]) : stop;
  }
  pairDelimiters(state.delimiters, state.spans);
  state.spans = state.spans.filter((span) => !span.dropped);
  return state;
}

export function renderInline(text, references) {
  return tokensToHtml(parseInline(String(text), references).tokens);
}

export function plainInline(text, references) {
  return parseInline(String(text), references).tokens.map(tokenText).join("");
}
