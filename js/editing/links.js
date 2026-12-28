// Tautan dan gambar.
import { editBetween, fenceMap, lineAt, splitLines } from "./source.js";
import { codeSpans } from "./code.js";

// Label tanpa kurung siku di dalamnya supaya pencocokan tetap linear.
const LINK = /(!?)\[((?:\\.|[^[\]\\])*)\]\((?:\\.|[^()\\\s]|\([^()\s]*\))*(?:\s+"[^"]*")?\)/g;
const URL_ONLY = /^(?:https?:\/\/|mailto:|www\.)\S+$/i;
const EMPTY_URL = "https://";
const PLACEHOLDER = { link: "teks", image: "keterangan" };

const escapeLabel = (label) => label.replace(/\\?([[\]])/g, "\\$1");
const escapeUrl = (url) =>
  url.trim().replace(/[\s()<>]/g, (char) => {
    return "%" + char.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0");
  });

const sign = (kind) => (kind === "image" ? "!" : "");

/** Markdown lengkap untuk tautan/gambar baru, beserta letak pilihannya. */
export function linkSnippet(kind, selected, options = {}) {
  const isUrl = URL_ONLY.test(selected);
  const label = options.label ?? (isUrl ? "" : selected || PLACEHOLDER[kind]);
  const url = options.url ?? (isUrl ? selected : EMPTY_URL);
  const shownLabel = options.label === undefined && selected && !isUrl ? label : escapeLabel(label);
  const shownUrl = options.url === undefined ? url : escapeUrl(url);
  const snippet = `${sign(kind)}[${shownLabel}](${shownUrl})`;
  const labelAt = sign(kind).length + 1;
  const urlAt = labelAt + shownLabel.length + 2;
  if (options.url !== undefined) return { snippet, start: snippet.length, end: snippet.length };
  if (isUrl) return { snippet, start: labelAt, end: labelAt };
  if (selected) return { snippet, start: urlAt, end: urlAt + shownUrl.length };
  return { snippet, start: labelAt, end: labelAt + shownLabel.length };
}

/** Tautan yang memuat pilihan pada baris: { from, to, label, image } atau null. */
function linkAround(line, start, end) {
  for (const match of line.text.matchAll(LINK)) {
    const from = line.start + match.index;
    const to = from + match[0].length;
    const inside = start === end ? start > from && start < to : start >= from && end <= to;
    if (inside) return { from, to, label: match[2], image: match[1] === "!" };
  }
  return null;
}

export function toggleLink({ text, start, end }, kind, options = {}) {
  const lines = splitLines(text);
  const index = lineAt(lines, start);
  if (fenceMap(lines)[index] || text.slice(start, end).includes("\n")) return null;
  const found = linkAround(lines[index], start, end);
  if (found) {
    if (found.image !== (kind === "image")) return null;
    const after = text.slice(0, found.from) + found.label + text.slice(found.to);
    return editBetween(text, after, found.from, found.from + found.label.length);
  }
  const selected = text.slice(start, end).trim();
  const from = selected ? start + text.slice(start, end).indexOf(selected) : start;
  const to = selected ? from + selected.length : end;
  const link = linkSnippet(kind, selected, options);
  const after = text.slice(0, from) + link.snippet + text.slice(to);
  return editBetween(text, after, from + link.start, from + link.end);
}

export function wrapLink({ text, start, end }, url) {
  const address = url.trim();
  const selected = text.slice(start, end);
  const label = selected.trim();
  if (!URL_ONLY.test(address) || !label || URL_ONLY.test(label) || label.includes("\n"))
    return null;
  const lines = splitLines(text);
  const index = lineAt(lines, start);
  const line = lines[index];
  if (fenceMap(lines)[index] || linkAround(line, start, end)) return null;
  const column = start - line.start;
  if (codeSpans(line.text).some((span) => column > span.from && column < span.to)) return null;
  const from = start + selected.indexOf(label);
  const snippet = `[${escapeLabel(label)}](${escapeUrl(address)})`;
  const after = text.slice(0, from) + snippet + text.slice(from + label.length);
  return editBetween(text, after, from + snippet.length);
}
