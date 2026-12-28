// Mengubah hasil `read` menjadi HTML per blok, beserta daftar judul dan hitungan tugas.

import { escapeHtml } from "./entities.js";
import { findLanguage, highlight } from "./highlight.js";
import { tokensToHtml } from "./inline-html.js";
import { parseInline, plainInline } from "./inline.js";

const ALERTS = {
  note: "Catatan",
  tip: "Saran",
  important: "Penting",
  warning: "Awas",
  caution: "Bahaya",
};

function inline(text, env) {
  return tokensToHtml(parseInline(text, env.references).tokens);
}

function slugify(text, used) {
  const base = text
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, "")
    .replaceAll(" ", "-");
  const slug = base || "bagian";
  let id = slug;
  let count = used.counts.get(slug) ?? 0;
  while (used.ids.has(id)) {
    count += 1;
    id = `${slug}-${count}`;
  }
  used.counts.set(slug, count);
  used.ids.add(id);
  return id;
}

function heading(block, env) {
  const { level } = block;
  const text = plainInline(block.text, env.references);
  const id = slugify(text, env.slugs);
  env.headings.push({ level, text, id, line: block.start });
  // Di dalam editor, id-nya diberi awalan supaya tidak bertabrakan dengan id halaman.
  const name = escapeHtml(env.interactive ? `isi-${id}` : id);
  return `<h${level} id="${name}">${inline(block.text, env)}</h${level}>`;
}

function code(block, env) {
  const known = findLanguage(block.lang);
  const lang = escapeHtml(known?.id ?? block.lang);
  const label = escapeHtml(known?.label ?? block.lang);
  const body = highlight(block.text, block.lang);
  const line = block.start - env.base;
  const data = `data-line="${line}" data-lang="${lang}" data-label="${label}"`;
  // Blok kode bisa digulung ke samping, jadi harus bisa difokus papan ketik.
  return `<figure class="code" ${data}><pre tabindex="0"><code>${body}</code></pre></figure>`;
}

function quote(block, env) {
  const body = renderAll(block.blocks, env);
  if (!block.alert) return `<blockquote>${body}</blockquote>`;
  const title = `<p class="note-title">${ALERTS[block.alert]}</p>`;
  return `<aside class="note note-${block.alert}">${title}${body}</aside>`;
}

function itemBody(item, tight, env) {
  const parts = item.blocks.map((block) =>
    tight && block.type === "paragraph" ? inline(block.text, env) : renderBlock(block, env),
  );
  return parts.join("\n");
}

function listItem(item, tight, env) {
  const line = `data-line="${item.start - env.base}"`;
  if (item.task === null) return `<li ${line}>${itemBody(item, tight, env)}</li>`;
  env.tasks.total += 1;
  if (item.task) env.tasks.done += 1;
  const first = item.blocks[0];
  const label = first?.type === "paragraph" ? plainInline(first.text, env.references) : "";
  const checked = item.task ? " checked" : "";
  const disabled = env.interactive ? "" : " disabled";
  const box = `<input type="checkbox" aria-label="${escapeHtml(label)}"${checked}${disabled}>`;
  const body = `<div class="task-body">${itemBody(item, tight, env)}</div>`;
  return `<li class="task" ${line}>${box}${body}</li>`;
}

function list(block, env) {
  const tag = block.ordered ? "ol" : "ul";
  const start = block.ordered && block.first !== 1 ? ` start="${block.first}"` : "";
  const items = block.items.map((item) => listItem(item, block.tight, env)).join("");
  return `<${tag}${start}>${items}</${tag}>`;
}

function tableRow(cells, tag, line, align, env) {
  const html = cells.map((cell, index) => {
    const side = align[index];
    const name = side === "center" || side === "right" ? ` class="align-${side}"` : "";
    return `<${tag}${name}>${inline(cell, env)}</${tag}>`;
  });
  return `<tr data-line="${line}">${html.join("")}</tr>`;
}

function table(block, env) {
  const first = block.start - env.base;
  const head = tableRow(block.head, "th", first, block.align, env);
  const rows = block.rows.map((row, index) =>
    tableRow(row, "td", first + 2 + index, block.align, env),
  );
  const body = `<thead>${head}</thead><tbody>${rows.join("")}</tbody>`;
  return `<div class="table"><table>${body}</table></div>`;
}

const RENDERERS = {
  heading,
  code,
  quote,
  list,
  table,
  paragraph: (block, env) => `<p>${inline(block.text, env)}</p>`,
  rule: () => "<hr>",
};

function renderBlock(block, env) {
  return RENDERERS[block.type](block, env);
}

function renderAll(blocks, env) {
  return blocks.map((block) => renderBlock(block, env)).join("\n");
}

/**
 * `data-line` di dalam HTML dihitung dari baris awal blok teratas, jadi HTML sebuah blok
 * tidak berubah hanya karena blok itu bergeser.
 */
export function render(doc, { interactive = false } = {}) {
  const env = {
    references: doc.references,
    interactive,
    base: 0,
    headings: [],
    slugs: { ids: new Set(), counts: new Map() },
    tasks: { done: 0, total: 0 },
  };
  const blocks = doc.blocks.map((block) => {
    env.base = block.start;
    const { type, start, end } = block;
    return { type, start, end, html: renderBlock(block, env) };
  });
  return { blocks, headings: env.headings, tasks: env.tasks };
}

export function toHtml(doc) {
  return render(doc)
    .blocks.map((block) => block.html)
    .join("\n");
}
