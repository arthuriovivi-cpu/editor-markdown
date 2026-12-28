// Pewarna kode: satu pemindai kecil yang digerakkan tabel di `languages.js`.

import { escapeHtml } from "./entities.js";
import { DEFINITIONS, DOUBLE, SINGLE } from "./languages.js";

const MAX_TEMPLATE_DEPTH = 8;

export const LANGUAGES = DEFINITIONS.map(({ id, label, aliases }) => ({ id, label, aliases })).sort(
  (a, b) => a.label.localeCompare(b.label, "en"),
);

const byName = new Map();
for (const definition of DEFINITIONS) {
  const found = LANGUAGES.find((language) => language.id === definition.id);
  for (const name of [definition.id, ...definition.aliases]) {
    byName.set(name, { language: found, table: definition.table });
  }
}

export function findLanguage(name) {
  return byName.get(String(name ?? "").toLowerCase())?.language ?? null;
}

const compiled = new WeakMap();

function pattern(table) {
  let regex = compiled.get(table);
  if (!regex) {
    regex = new RegExp(table.rules.map(([, source]) => `(${source})`).join("|"), "gmu");
    compiled.set(table, regex);
  }
  return regex;
}

function nextChar(code, index) {
  let next = index;
  while (code[next] === " " || code[next] === "\t") next += 1;
  return code[next];
}

function previousIndex(code, index) {
  let previous = index - 1;
  while (previous >= 0 && /\s/.test(code[previous])) previous -= 1;
  return previous;
}

function classify(code, start, word, table) {
  const key = table.caseless ? word.toLowerCase() : word;
  const before = code[start - 1];
  const after = nextChar(code, start + word.length);
  if (before === ".") return after === "(" ? "function" : "property";
  if (table.keys && after === ":" && "{,".includes(code[previousIndex(code, start)])) {
    return "property";
  }
  if (table.keywords.has(key)) return "keyword";
  if (table.constants.has(key)) return "constant";
  if (table.types.has(key)) return "type";
  if (after === "(") return "function";
  if (table.capitals && /^\p{Lu}.*\p{Ll}/u.test(word)) return "type";
  return null;
}

const BEFORE_REGEX = /(?:^|[^\w$.])(?:return|typeof|case|in|of|delete|void|throw|new|else|yield)$/;

/** `/` memulai regex hanya kalau sebelumnya bukan nilai; kalau tidak, itu pembagian. */
function regexEnd(code, start) {
  const previous = previousIndex(code, start);
  const allowed =
    previous < 0 ||
    "(,=:[!&|?{};+-*%<>~^".includes(code[previous]) ||
    BEFORE_REGEX.test(code.slice(Math.max(0, previous - 8), previous + 1));
  if (!allowed) return 0;
  const body = /\/(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\\n[])+\/[a-z]*/y;
  body.lastIndex = start;
  return body.test(code) ? body.lastIndex : 0;
}

function nestedEnd(code, start) {
  const marks = /\/\*|\*\//g;
  marks.lastIndex = start;
  let depth = 0;
  for (let found = marks.exec(code); found; found = marks.exec(code)) {
    depth += found[0] === "/*" ? 1 : -1;
    if (depth === 0) return marks.lastIndex;
  }
  return code.length;
}

/** Template literal: bagian teks diwarnai string, isi `${}` dipindai sebagai kode. */
function templateEnd(code, start, table, tokens, depth) {
  let segment = start;
  let index = start + 1;
  while (index < code.length) {
    if (code[index] === "\\") {
      index += 2;
    } else if (code[index] === "`") {
      tokens.push([segment, index + 1, "string"]);
      return index + 1;
    } else if (code.startsWith("${", index) && depth < MAX_TEMPLATE_DEPTH) {
      tokens.push([segment, index + 2, "string"]);
      segment = scan(code, table, index + 2, tokens, depth + 1);
      index = segment + 1;
    } else {
      index += 1;
    }
  }
  if (segment < code.length) tokens.push([segment, code.length, "string"]);
  return code.length;
}

/** Tangani satu kecocokan dan kembalikan posisi lanjutannya. */
function take(code, table, match, tokens, depth) {
  const type =
    table.rules[match.findIndex((group, index) => index > 0 && group !== undefined) - 1][0];
  let start = match.index;
  let end = start + match[0].length;
  if (type === "template") return templateEnd(code, start, table, tokens, depth);
  if (type === "regex") {
    const stop = regexEnd(code, start);
    if (stop) tokens.push([start, stop, "string"]);
    return stop || start + 1;
  }
  let name = type;
  if (type === "nested") {
    end = nestedEnd(code, start);
    name = "comment";
  } else if (type === "word") {
    name = classify(code, start, match[0], table);
  } else if (type === "key") {
    name = nextChar(code, end) === ":" ? "property" : "string";
  } else if (type === "property" || type === "type") {
    start += /^[ \t]*(?:- )?/.exec(match[0])[0].length;
  }
  if (name && end > start) tokens.push([start, end, name]);
  return Math.max(end, match.index + 1);
}

/** Posisi `}` yang menutup `${`, atau -1; `braces.open` menghitung kurung di dalamnya. */
function closingBrace(code, from, to, braces) {
  for (let index = from; index < to; index += 1) {
    if (code[index] === "{") braces.open += 1;
    else if (code[index] === "}") {
      if (braces.open === 0) return index;
      braces.open -= 1;
    }
  }
  return -1;
}

function scan(code, table, from, tokens, depth) {
  const regex = pattern(table);
  const braces = { open: 0 };
  let position = from;
  while (position < code.length) {
    regex.lastIndex = position;
    const match = regex.exec(code);
    const stop = match ? match.index : code.length;
    if (depth > 0) {
      const close = closingBrace(code, position, stop, braces);
      if (close >= 0) return close;
    }
    if (!match) break;
    position = take(code, table, match, tokens, depth);
  }
  return code.length;
}

const MARKUP = /<!--[^]*?(?:-->|(?![^]))|<![^<>]*>?|<\/?[A-Za-z][\w:.-]*|&#?\w+;/g;
const ATTRIBUTE = /\s*(?:(\/?>)|([^\s"'<>/=]+)([ \t]*=[ \t]*)?|\/)/y;
const VALUE = new RegExp(`${DOUBLE}|${SINGLE}|[^\\s>]+`, "y");
const EMBEDDED = { script: "javascript", style: "css" };

/** Atribut sebuah tag; hasilnya posisi setelah `>` atau tempat tag itu terputus. */
function attributes(code, from, tokens) {
  let position = from;
  while (position < code.length) {
    ATTRIBUTE.lastIndex = position;
    const match = ATTRIBUTE.exec(code);
    if (!match) return { end: position, closed: false };
    const [, close, name, equals] = match;
    position = ATTRIBUTE.lastIndex;
    if (close) {
      tokens.push([position - close.length, position, "tag"]);
      return { end: position, closed: close === ">" };
    }
    if (!name) continue;
    const start = match.index + match[0].indexOf(name);
    tokens.push([start, start + name.length, "property"]);
    VALUE.lastIndex = position;
    if (equals && VALUE.test(code)) {
      tokens.push([position, VALUE.lastIndex, "string"]);
      position = VALUE.lastIndex;
    }
  }
  return { end: position, closed: false };
}

function embedded(code, name, from, tokens) {
  const closing = new RegExp(`</${name}`, "gi");
  closing.lastIndex = from;
  const found = closing.exec(code);
  const end = found ? found.index : code.length;
  for (const [start, stop, type] of tokenize(code.slice(from, end), EMBEDDED[name])) {
    tokens.push([from + start, from + stop, type]);
  }
  return end;
}

function scanMarkup(code, tokens) {
  let position = 0;
  while (position < code.length) {
    MARKUP.lastIndex = position;
    const match = MARKUP.exec(code);
    if (!match) return;
    const text = match[0];
    position = MARKUP.lastIndex;
    let type = "tag";
    if (text.startsWith("<!--")) type = "comment";
    else if (text.startsWith("<!")) type = "keyword";
    else if (text.startsWith("&")) type = "constant";
    tokens.push([match.index, position, type]);
    if (type !== "tag") continue;
    const tag = attributes(code, position, tokens);
    position = tag.end;
    const name = text.slice(1).toLowerCase();
    if (tag.closed && Object.hasOwn(EMBEDDED, name)) {
      position = embedded(code, name, position, tokens);
    }
  }
}

/** Token `[awal, akhir, jenis]` berurutan dan tidak saling menimpa. */
export function tokenize(code, name) {
  const table = byName.get(String(name ?? "").toLowerCase())?.table;
  const tokens = [];
  if (!table) return tokens;
  if (table.markup) scanMarkup(code, tokens);
  else scan(code, table, 0, tokens, 0);
  return tokens;
}

export function highlight(code, name) {
  const source = String(code);
  let html = "";
  let done = 0;
  for (const [start, end, type] of tokenize(source, name)) {
    const inside = escapeHtml(source.slice(start, end));
    html += `${escapeHtml(source.slice(done, start))}<span class="tok-${type}">${inside}</span>`;
    done = end;
  }
  return html + escapeHtml(source.slice(done));
}
