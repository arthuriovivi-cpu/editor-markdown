// Menutup `]`: membentuk tautan atau gambar kalau alamatnya ada dan aman.

import { pairDelimiters } from "./emphasis.js";
import { unescapeText } from "./entities.js";
import { normalizeLabel, parseDestination, parseTitle, safeUrl, skipSpace } from "./links.js";

/** Bentuk `(alamat "judul")` tepat setelah `]`. */
function inlineTarget(text, start) {
  if (text[start] !== "(") return null;
  let index = skipSpace(text, start + 1);
  let url = { from: index, to: index, end: index };
  if (text[index] !== ")") url = parseDestination(text, index);
  if (!url) return null;
  index = skipSpace(text, url.end);
  const title = index > url.end ? parseTitle(text, index) : null;
  if (title) index = skipSpace(text, title.end);
  if (text[index] !== ")") return null;
  const href = unescapeText(text.slice(url.from, url.to));
  return { href, title: title?.value ?? "", end: index + 1, url: [url.from, url.to] };
}

/** Bentuk rujukan: `[teks][label]`, `[teks][]`, atau `[label]` saja. */
function referenceTarget(state, opener, close) {
  const { text, references } = state;
  if (!references.size) return null;
  let label = null;
  let end = close + 1;
  if (text[end] === "[") {
    const found = /\[((?:\\[^]|[^\\[\]]){0,999})\]/y;
    found.lastIndex = end;
    const match = found.exec(text);
    if (match) {
      label = match[1];
      end += match[0].length;
    }
  }
  if (!label) {
    if (close - opener.token.end > 999) return null;
    label = text.slice(opener.token.end, close);
  }
  const reference = references.get(normalizeLabel(label));
  return reference ? { ...reference, end, url: null } : null;
}

function record(state, opener, close, target) {
  const from = opener.token.start;
  const marks = [[from, opener.token.end]];
  if (target.url) marks.push([close, target.url[0]], [target.url[1], target.end]);
  else marks.push([close, target.end]);
  state.spans.push({
    name: opener.image ? "image" : "link",
    from,
    to: target.end,
    marks,
    content: [opener.token.end, close],
    url: target.url,
  });
}

/** Tautan tidak boleh bersarang, jadi alamat polos di dalam label kembali jadi teks. */
function flattenAutolinks(state, from) {
  for (let index = Math.max(from, state.autoFrom); index < state.tokens.length; index += 1) {
    const token = state.tokens[index];
    if (token.type !== "auto") continue;
    token.type = "text";
    token.span.dropped = true;
  }
  state.autoFrom = state.tokens.length;
}

function dropTags(state, length) {
  while (state.tags.length > length) {
    const { name } = state.tags.pop().token;
    state.openTags.set(name, state.openTags.get(name) - 1);
  }
}

export function closeBracket(state, index) {
  const opener = state.brackets.pop();
  const active = opener && (opener.image || state.brackets.length >= state.linkFloor);
  state.linkFloor = Math.min(state.linkFloor, state.brackets.length);
  const target = active
    ? (inlineTarget(state.text, index + 1) ?? referenceTarget(state, opener, index))
    : null;
  const href = target ? safeUrl(target.href, opener.image) : null;
  if (href === null) {
    state.tokens.push({ type: "text", value: "]", start: index, end: index + 1 });
    return index + 1;
  }
  const link = { image: opener.image, href, title: target.title };
  Object.assign(opener.token, { type: "open", link });
  if (!opener.image) {
    flattenAutolinks(state, opener.at);
    state.linkFloor = state.brackets.length;
  }
  pairDelimiters(state.delimiters.splice(opener.delimiters), state.spans);
  dropTags(state, opener.tags);
  state.tokens.push({ type: "close", link, start: index, end: target.end });
  record(state, opener, index, target);
  return target.end;
}
