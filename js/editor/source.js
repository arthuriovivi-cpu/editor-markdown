// Kolom teks: textarea bening di atas lapisan berwarna yang isinya persis sama.
// Mengetik, memilih, dan membaca layar tetap urusan textarea; lapisannya hanya untuk dilihat.

import { applyMark, pressEnter, pressTab, wrapLink } from "../editing/commands.js";
import { History } from "./history.js";

const SHORTCUTS = {
  b: ["bold"],
  i: ["italic"],
  e: ["code"],
  k: ["link"],
  "shift+x": ["strike"],
  "shift+7": ["ordered"],
  "shift+8": ["list"],
  "shift+9": ["task"],
  "shift+.": ["quote"],
  "alt+1": ["heading", { level: 1 }],
  "alt+2": ["heading", { level: 2 }],
  "alt+3": ["heading", { level: 3 }],
};

function shortcutOf(event) {
  // event.code dipakai untuk angka dan titik, karena Shift mengubah event.key-nya.
  const key = event.code
    .replace(/^(Key|Digit)/, "")
    .replace("Period", ".")
    .toLowerCase();
  return SHORTCUTS[`${event.altKey ? "alt+" : ""}${event.shiftKey ? "shift+" : ""}${key}`];
}

export class Source {
  /** `changed(how)` dipanggil setiap teksnya berubah, `moved()` setiap kursornya pindah. */
  constructor(pane, { changed, moved }) {
    this.pane = pane;
    this.area = pane.querySelector("textarea");
    this.layer = pane.querySelector(".paint");
    this.changed = changed;
    this.moved = moved;
    this.history = new History();
    this.composing = false;
    this.painted = [];
    this.#listen();
  }

  get state() {
    const { value, selectionStart, selectionEnd } = this.area;
    return { text: value, start: selectionStart, end: selectionEnd };
  }

  get text() {
    return this.area.value;
  }

  /** Buka dokumen lain. Riwayatnya mulai dari awal. */
  load(text, caret = 0) {
    this.area.value = text;
    this.area.setSelectionRange(caret, caret);
    this.history.reset(this.state);
    this.changed("load");
  }

  /** Terapkan sebuah suntingan sebagai satu langkah yang bisa diurungkan. */
  apply(edit) {
    if (!edit) return false;
    this.area.setRangeText(edit.insert, edit.from, edit.to, "end");
    this.area.setSelectionRange(edit.start, edit.end);
    this.history.record(this.state);
    this.changed("edit");
    return true;
  }

  /**
   * Ubah teks tanpa membuat langkah baru di riwayat, dan tanpa memindahkan kursor. Kalau papan
   * ketik HP sedang menyusun sebuah kata, tunggu sampai katanya selesai.
   */
  amend(makeEdit) {
    if (this.composing) {
      this.area.addEventListener("compositionend", () => setTimeout(() => this.amend(makeEdit)), {
        once: true,
      });
      return;
    }
    const { start, end, text } = this.state;
    const edit = makeEdit(text);
    if (!edit) return;
    this.area.setRangeText(edit.insert, edit.from, edit.to, "preserve");
    this.area.setSelectionRange(start, end);
    this.history.now = this.state;
    this.changed("amend");
  }

  mark(kind, options) {
    return this.apply(applyMark(this.state, kind, options));
  }

  undo() {
    this.#restore(this.history.undo());
  }

  redo() {
    this.#restore(this.history.redo());
  }

  #restore(state) {
    if (!state) return;
    this.area.value = state.text;
    this.area.setSelectionRange(state.start, state.end);
    this.changed("undo");
  }

  #listen() {
    const { area } = this;
    area.addEventListener("compositionstart", () => (this.composing = true));
    area.addEventListener("compositionend", () => (this.composing = false));
    area.addEventListener("input", () => {
      this.history.record(this.state, true);
      this.changed("type");
    });
    area.addEventListener("beforeinput", (event) => {
      const own = {
        historyUndo: () => this.undo(),
        historyRedo: () => this.redo(),
        insertLineBreak: () => this.apply(pressEnter(this.state)),
      }[event.inputType];
      if (own && own() !== false) event.preventDefault();
    });
    area.addEventListener("keydown", (event) => this.#keydown(event));
    area.addEventListener("paste", (event) => {
      const url = event.clipboardData?.getData("text/plain").trim();
      if (url && this.apply(wrapLink(this.state, url))) event.preventDefault();
    });
    document.addEventListener("selectionchange", () => {
      if (document.activeElement !== area) return;
      this.history.move(area.selectionStart, area.selectionEnd);
      this.moved();
    });
  }

  #keydown(event) {
    if (event.key === "Tab" && !event.ctrlKey && !event.metaKey && !event.altKey) {
      if (this.apply(pressTab(this.state, event.shiftKey))) event.preventDefault();
      return;
    }
    if (!event.ctrlKey && !event.metaKey) return;
    const key = event.key.toLowerCase();
    if (key === "z" || key === "y") {
      event.preventDefault();
      if (key === "y" || event.shiftKey) this.redo();
      else this.undo();
      return;
    }
    const shortcut = shortcutOf(event);
    if (!shortcut) return;
    event.preventDefault();
    this.mark(...shortcut);
  }

  /** Tampilkan warna baru. Hanya baris yang berubah yang disentuh. */
  paint(lines) {
    const { layer, painted } = this;
    let top = 0;
    while (top < lines.length && top < painted.length && lines[top] === painted[top]) top++;
    let [end, old] = [lines.length, painted.length];
    while (end > top && old > top && lines[end - 1] === painted[old - 1]) {
      end--;
      old--;
    }
    for (let i = top; i < Math.min(end, old); i++) layer.children[i].innerHTML = lines[i];
    for (let i = old; i > end; i--) layer.children[i - 1].remove();
    const after = layer.children[old] ?? null;
    for (let i = old; i < end; i++) {
      const row = document.createElement("div");
      row.className = "line";
      row.innerHTML = lines[i];
      layer.insertBefore(row, after);
    }
    const changed = { before: painted.slice(top, old), after: lines.slice(top, end) };
    this.painted = lines;
    return changed;
  }

  /** Kotak kursor di layar, diukur dari lapisan berwarna. */
  caretRect(offset = this.area.selectionEnd) {
    const before = this.text.slice(0, offset);
    const start = before.lastIndexOf("\n") + 1;
    const line = before.split("\n").length - 1;
    return this.#pointRect(line, offset - start);
  }

  #pointRect(line, column) {
    const row = this.layer.children[line];
    if (!row) return this.layer.getBoundingClientRect();
    const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
    let left = column;
    let node = walker.nextNode();
    while (node && left > node.length) {
      left -= node.length;
      node = walker.nextNode();
    }
    if (!node) return row.getBoundingClientRect();
    const range = document.createRange();
    range.setStart(node, left);
    range.collapse(true);
    return range.getClientRects()[0] ?? row.getBoundingClientRect();
  }

  lineRect(line) {
    return this.layer.children[line]?.getBoundingClientRect() ?? null;
  }

  /** Baris di ketinggian `y` layar; di bawah baris terakhir berarti baris terakhir. */
  lineAt(y) {
    const rows = this.layer.children;
    let [low, high] = [0, rows.length - 1];
    while (low < high) {
      const middle = (low + high) >> 1;
      if (rows[middle].getBoundingClientRect().bottom > y) high = middle;
      else low = middle + 1;
    }
    return low;
  }

  /** Gulung secukupnya supaya kursor tidak menempel di tepi. */
  revealCaret() {
    const caret = this.caretRect();
    const pane = this.pane.getBoundingClientRect();
    const [above, below] = [48, Math.min(110, pane.height * 0.28)];
    if (caret.bottom > pane.bottom - below)
      this.pane.scrollTop += caret.bottom - pane.bottom + below;
    else if (caret.top < pane.top + above) this.pane.scrollTop -= pane.top + above - caret.top;
  }

  goToLine(line) {
    const offset = this.text.split("\n", line + 1).join("\n").length;
    this.area.focus({ preventScroll: true });
    this.area.setSelectionRange(offset, offset);
    this.revealCaret();
    this.moved();
  }
}
