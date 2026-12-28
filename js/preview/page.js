// Kolom hasil: satu bungkus per blok, dan hanya blok yang berubah yang disentuh.

import { calm, icon, make } from "../dom.js";
import { LANGUAGES } from "../markdown/highlight.js";
import { toast } from "../ui/toast.js";
import { morph } from "./morph.js";

const slide = { duration: 520, easing: "cubic-bezier(.3,1.5,.5,1)" };

function tryDecode(text) {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

export class Page {
  /**
   * Yang bisa dilakukan pengunjung di sini dilaporkan lewat `toggled(line)`,
   * `languageChosen(line, id)`, dan `jumped(line)`. Semua barisnya baris di teks Markdown.
   */
  constructor(article, actions) {
    this.article = article;
    this.actions = actions;
    this.blocks = [];
    this.tail = article.querySelector(".empty"); // blok selalu disisipkan sebelum ini
    this.#listen();
  }

  /** Tampilkan hasil baru. `quiet` untuk dokumen yang baru dibuka: tanpa animasi per blok. */
  show(next, { quiet = false } = {}) {
    const old = this.blocks;
    let top = 0;
    while (top < next.length && top < old.length && next[top].html === old[top].html) top++;
    let [end, oldEnd] = [next.length, old.length];
    while (end > top && oldEnd > top && next[end - 1].html === old[oldEnd - 1].html) {
      end--;
      oldEnd--;
    }
    const kept = (block, from) => Object.assign(from, { start: block.start, end: block.end });
    const middle = next.slice(top, end);
    const spare = old.slice(top, oldEnd);
    const shifts = !quiet && middle.length !== spare.length && !calm();
    const before = shifts ? this.#positions(old.slice(oldEnd)) : null;

    // Blok yang cuma berpindah tempat memakai bungkus lamanya.
    const reused = middle.map((block) => {
      const index = spare.findIndex((candidate) => candidate?.html === block.html);
      return index < 0 ? null : spare.splice(index, 1, null)[0];
    });
    const rest = spare.filter(Boolean);
    const anchor = old[oldEnd]?.node ?? this.tail;
    const made = middle.map((block, index) => {
      const mine = reused[index] ?? rest.shift();
      return mine ? this.#update(mine, block, quiet) : this.#create(block, quiet);
    });
    for (const { node } of rest) node.remove();
    this.#arrange(made, anchor);

    this.blocks = [
      ...next.slice(0, top).map((block, i) => kept(block, old[i])),
      ...made,
      ...next.slice(end).map((block, i) => kept(block, old[oldEnd + i])),
    ];
    this.article.classList.toggle("blank", !next.length);
    if (before) this.#settle(before);
  }

  /** Taruh bungkusnya berurutan di depan `anchor`. Yang sudah di tempatnya tidak disentuh. */
  #arrange(entries, anchor) {
    let after = anchor;
    for (const { node } of entries.toReversed()) {
      if (node.nextSibling !== after) this.article.insertBefore(node, after);
      after = node;
    }
  }

  #create(block, quiet) {
    const content = make("div", { class: "content" });
    content.innerHTML = block.html;
    const grip = make(
      "button",
      {
        type: "button",
        class: "grip",
        "aria-label": "Pindahkan bagian ini",
        title: "Seret untuk memindahkan",
      },
      icon("genggam"),
    );
    const node = make("div", { class: "block", "data-type": block.type }, grip, content);
    if (block.type === "code") node.append(this.#codeTools(content));
    if (!quiet) node.classList.add("arriving");
    return { ...block, node, content };
  }

  #update(entry, block, quiet) {
    const { node, content } = entry;
    if (entry.html !== block.html) {
      if (entry.type === block.type) {
        for (const fresh of morph(content, block.html)) if (!quiet) fresh.classList.add("fresh");
      } else {
        content.innerHTML = block.html;
        node.dataset.type = block.type;
        node.querySelector(".code-tools")?.remove();
        if (!quiet) node.classList.add("turned");
      }
      if (block.type === "code") {
        node.querySelector(".code-tools")?.remove();
        node.append(this.#codeTools(content));
      }
    }
    return Object.assign(entry, block);
  }

  #codeTools(content) {
    const { lang, label } = content.querySelector(".code").dataset;
    const known = LANGUAGES.some(({ id }) => id === lang);
    const option = (id, text) => make("option", { value: id, selected: id === lang }, text);
    const select = make(
      "select",
      { "aria-label": "Bahasa kode" },
      option("", "Teks biasa"),
      ...(lang && !known ? [option(lang, label)] : []),
      ...LANGUAGES.map(({ id, label: name }) => option(id, name)),
    );
    const copy = make("button", { type: "button", class: "copy" }, "Salin");
    return make("div", { class: "code-tools" }, select, copy);
  }

  #positions(entries) {
    return entries.slice(0, 40).map((entry) => [entry, entry.node.offsetTop]);
  }

  /** Blok di bawahnya meluncur ke tempat barunya. */
  #settle(before) {
    for (const [{ node }, top] of before) {
      const move = top - node.offsetTop;
      if (move) node.animate({ translate: [`0 ${move}px`, "0 0"] }, slide);
    }
  }

  #entryOf(element) {
    const node = element.closest(".block");
    return this.blocks.find((entry) => entry.node === node);
  }

  /** Baris di teks Markdown untuk sebuah elemen di hasil. */
  lineOf(element) {
    const entry = this.#entryOf(element);
    if (!entry) return null;
    const row = element.closest("[data-line]");
    return entry.start + (row && entry.node.contains(row) ? Number(row.dataset.line) : 0);
  }

  entryAtLine(line) {
    return this.blocks.findLast((entry) => entry.start <= line) ?? this.blocks[0] ?? null;
  }

  entryAt(x, y) {
    const element = document.elementFromPoint(x, y);
    return element && this.article.contains(element) ? this.#entryOf(element) : null;
  }

  #listen() {
    const { article, actions } = this;
    article.addEventListener("change", (event) => {
      if (event.target.matches(".task > input")) actions.toggled(this.lineOf(event.target));
      if (event.target.matches(".code-tools select")) {
        actions.languageChosen(this.#entryOf(event.target).start, event.target.value);
      }
    });
    article.addEventListener("click", (event) => {
      const copy = event.target.closest(".copy");
      if (copy) return this.#copy(copy);
      const link = event.target.closest("a");
      if (link) return this.#follow(link, event);
      if (event.target.closest("a, input, select, button") || String(getSelection())) return;
      const line = this.lineOf(event.target);
      if (line !== null) actions.jumped(line);
    });
    article.addEventListener("animationend", ({ target }) => {
      target.classList.remove("arriving", "turned", "fresh");
    });
    article.addEventListener("error", ({ target }) => target.classList.add("missing"), true);
    article.addEventListener("load", ({ target }) => target.classList.remove("missing"), true);
  }

  /** Tautan ke judul menggulung halaman. Tautan ke berkas lain tidak boleh menutup editornya. */
  #follow(link, event) {
    if (link.target === "_blank") return;
    const href = link.getAttribute("href");
    if (/^(mailto|tel):/i.test(href)) return;
    event.preventDefault();
    if (!href.startsWith("#")) {
      toast("Tautan ke berkas lain baru jalan di halaman yang sudah diunduh.");
      return;
    }
    const heading = [...this.article.querySelectorAll("[id^='isi-']")].find(
      ({ id }) => id.slice(4) === tryDecode(href.slice(1)),
    );
    heading?.scrollIntoView({ behavior: calm() ? "auto" : "smooth" });
  }

  async #copy(button) {
    const code = button.closest(".block").querySelector("pre").textContent;
    const done = await navigator.clipboard.writeText(code).then(
      () => true,
      () => false,
    );
    button.textContent = done ? "Tersalin" : "Gagal";
    setTimeout(() => (button.textContent = "Salin"), 1600);
  }
}
