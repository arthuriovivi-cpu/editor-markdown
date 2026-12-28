// Bagian-bagian tautan: alamat, judul, definisi rujukan, dan penyaring alamat yang aman.

import { PUNCTUATION, unescapeText } from "./entities.js";

const MAX_PARENS = 32;
const MAX_LABEL = 999;

export function skipSpace(text, index) {
  let next = index;
  while (text[next] === " " || text[next] === "\t" || text[next] === "\n") next += 1;
  return next;
}

function escaped(text, index) {
  return text[index] === "\\" && PUNCTUATION.test(text[index + 1] ?? "");
}

function angleDestination(text, start) {
  for (let index = start + 1; index < text.length; index += 1) {
    const char = text[index];
    if (char === ">") return { from: start + 1, to: index, end: index + 1 };
    if (char === "<" || char === "\n") return null;
    if (escaped(text, index)) index += 1;
  }
  return null;
}

/** Alamat tautan mulai `start`: `{ from, to, end }`, atau null. */
export function parseDestination(text, start) {
  if (text[start] === "<") return angleDestination(text, start);
  let depth = 0;
  let index = start;
  for (; index < text.length; index += 1) {
    const char = text[index];
    if (char <= " " || char === "\u007f") break;
    if (escaped(text, index)) index += 1;
    else if (char === "(") {
      depth += 1;
      if (depth > MAX_PARENS) return null;
    } else if (char === ")") {
      if (depth === 0) break;
      depth -= 1;
    }
  }
  return depth === 0 ? { from: start, to: index, end: index } : null;
}

export function parseTitle(text, start) {
  const open = text[start];
  if (open !== '"' && open !== "'" && open !== "(") return null;
  const close = open === "(" ? ")" : open;
  for (let index = start + 1; index < text.length; index += 1) {
    const char = text[index];
    if (char === close) {
      return { value: unescapeText(text.slice(start + 1, index)), end: index + 1 };
    }
    if (char === "(" && open === "(") return null;
    if (escaped(text, index)) index += 1;
  }
  return null;
}

export function normalizeLabel(label) {
  return label.trim().replace(/\s+/g, " ").toLowerCase().toUpperCase();
}

function titleToLineEnd(text, index) {
  const title = parseTitle(text, index);
  return title && skipSpace(text, title.end) === text.length ? title : null;
}

/** Definisi rujukan `[label]: alamat "judul"` di awal blok, atau null. */
export function readDefinition(views, index) {
  const first = views[index].text;
  const match = /^ {0,3}\[((?:\\[^]|[^\\[\]])+)\]:/.exec(first);
  if (!match || match[1].length > MAX_LABEL || !match[1].trim()) return null;
  // `[^1]: …` adalah catatan kaki. Belum didukung, jadi biarkan terbaca sebagai teks.
  if (match[1].startsWith("^")) return null;
  let urlLine = index;
  let text = first;
  let from = skipSpace(first, match[0].length);
  if (from === first.length) {
    urlLine += 1;
    text = views[urlLine]?.text ?? "";
    from = skipSpace(text, 0);
  }
  const url = from < text.length ? parseDestination(text, from) : null;
  if (!url) return null;
  const after = skipSpace(text, url.end);
  let title = after > url.end ? titleToLineEnd(text, after) : null;
  if (!title && after < text.length) return null;
  let next = urlLine + 1;
  if (!title && views[next]) {
    title = titleToLineEnd(views[next].text, skipSpace(views[next].text, 0));
    if (title) next += 1;
  }
  return {
    label: normalizeLabel(match[1]),
    labelEnd: match[0].length - 2,
    href: unescapeText(text.slice(url.from, url.to)),
    title: title?.value ?? "",
    urlLine,
    urlFrom: url.from,
    urlLength: url.to - url.from,
    next,
  };
}

const LINK_SCHEMES = new Set(["http", "https", "mailto", "tel"]);
const IMAGE_SCHEMES = new Set(["http", "https"]);
const DATA_IMAGE = /^data:image\/(?:png|jpeg|gif|webp|avif);base64,[a-z0-9+/]*={0,2}$/i;
const UNSAFE_CHARS = /[^A-Za-z0-9\-._~:/?#@!$&'()*+,;=%[\]]+/g;

function encodeUrl(url) {
  const whole = url.replace(/\p{Surrogate}/gu, "\ufffd");
  return whole.replace(UNSAFE_CHARS, (part) => encodeURIComponent(part));
}

/** Alamat yang sudah disandikan, atau null kalau skemanya tidak diizinkan. */
export function safeUrl(url, image) {
  if (image && DATA_IMAGE.test(url)) return url;
  // Peramban mengabaikan spasi dan huruf kendali di dalam skema, jadi buang dulu sebelum menilai.
  // eslint-disable-next-line no-control-regex
  const bare = url.replace(/[\u0000-\u0020\u007f-\u00a0\u2000-\u200f\u2028\u2029\ufeff]/g, "");
  const scheme = /^([^/?#]*?):/.exec(bare);
  if (scheme) {
    const allowed = image ? IMAGE_SCHEMES : LINK_SCHEMES;
    if (!allowed.has(scheme[1].toLowerCase()) || !url.startsWith(scheme[0])) return null;
  }
  return encodeUrl(url);
}

export function isExternal(href) {
  return /^(?:https?:)?\/\//i.test(href);
}
