// Mengubah token inline menjadi HTML atau teks polos.

import { escapeHtml } from "./entities.js";
import { isExternal } from "./links.js";

function linkOpen({ href, title }) {
  const extra = title ? ` title="${escapeHtml(title)}"` : "";
  const away = isExternal(href) ? ' target="_blank" rel="noopener noreferrer"' : "";
  return `<a href="${escapeHtml(href)}"${extra}${away}>`;
}

function imageTag({ href, title }, alt) {
  const extra = title ? ` title="${escapeHtml(title)}"` : "";
  return `<img src="${escapeHtml(href)}" alt="${escapeHtml(alt)}"${extra} loading="lazy">`;
}

/** Isi teks sebuah token, tanpa tanda apa pun. */
export function tokenText(token) {
  if (token.type === "text" || token.type === "code" || token.type === "auto") return token.value;
  if (token.type === "delim") return token.ch.repeat(token.right - token.left);
  if (token.type === "soft" || token.type === "br") return " ";
  return token.type === "tag" && !token.paired ? token.raw : "";
}

function tokenHtml(token) {
  switch (token.type) {
    case "delim": {
      const closes = token.closes.map((tag) => `</${tag}>`).join("");
      const opens = token.opens.map((tag) => `<${tag}>`).join("");
      return closes + tokenText(token) + opens;
    }
    case "code":
      return `<code>${escapeHtml(token.value)}</code>`;
    case "auto":
      return `${linkOpen(token)}${escapeHtml(token.value)}</a>`;
    case "br":
      return "<br>";
    case "soft":
      return "\n";
    case "tag":
      return token.paired ? token.raw : escapeHtml(token.raw);
    case "open":
      return linkOpen(token.link);
    case "close":
      return "</a>";
    default:
      return escapeHtml(tokenText(token));
  }
}

export function tokensToHtml(tokens) {
  let html = "";
  let images = 0;
  let alt = "";
  for (const token of tokens) {
    const image = token.link?.image;
    if (image && token.type === "open") {
      images += 1;
    } else if (image) {
      images -= 1;
      if (images === 0) {
        html += imageTag(token.link, alt);
        alt = "";
      }
    } else if (images > 0) {
      alt += tokenText(token);
    } else {
      html += tokenHtml(token);
    }
  }
  return html;
}
