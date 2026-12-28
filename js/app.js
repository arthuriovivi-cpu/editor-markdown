// Merangkai semuanya: teks berubah, dibaca sekali, lalu diteruskan ke lapisan warna, hasil, jeli,
// warna halaman, dan penyimpanan.

import { $, calm, isNarrow, onLayoutChange } from "./dom.js";
import { openDocuments, titleOf } from "./documents.js";
import { moveLines, applyMarkToLine, setCodeLanguage, toggleTask } from "./editing/commands.js";
import { Source } from "./editor/source.js";
import { accent } from "./export.js";
import { FLAVOURS, css } from "./jelly/flavours.js";
import { Gang } from "./jelly/gang.js";
import { makeLogo } from "./jelly/logo.js";
import { MARKS } from "./jelly/marks.js";
import { lively } from "./jelly/portrait.js";
import { rain } from "./jelly/rain.js";
import { Stage } from "./jelly/stage.js";
import { read } from "./markdown/blocks.js";
import { render } from "./markdown/render.js";
import { marksAt, paintSource } from "./markdown/source.js";
import { Page } from "./preview/page.js";
import { makeReorder } from "./preview/reorder.js";
import { unpackLink } from "./share.js";
import { Divider } from "./ui/divider.js";
import { makeDocumentsPanel } from "./ui/documents-panel.js";
import { makeExportPanel } from "./ui/export-panel.js";
import { drift, pour } from "./ui/ground.js";
import { makeHints } from "./ui/hint.js";
import { syncScroll } from "./ui/scroll-sync.js";
import { makeTablePicker } from "./ui/table-picker.js";
import { toast } from "./ui/toast.js";
import { finishQuest, welcome } from "./welcome.js";
import { countWords, readingTime } from "./words.js";

const root = document.documentElement;
const [sourcePane, resultPane, article] = ["#sumber", "#hasil", "#halaman"].map((id) => $(id));
const [target, marker, switcher] = [$(".target"), $("#penunjuk"), $("#pindah")];

// Tanda yang memegang satu blok penuh mewarnai halaman; tebal atau miring terlalu sering lewat.
const COLOURING = ["heading", "quote", "list", "ordered", "task", "code", "table", "image"];

for (const [kind, { colour, ink }] of Object.entries(FLAVOURS)) {
  root.style.setProperty(`--${kind}`, css(colour));
  root.style.setProperty(`--${kind}-ink`, css(ink));
}

const store = openDocuments(localStorageOrNull());
const stage = new Stage();
let doc = read("");
let flavour = "heading";
let allDone = false;
let typedAt = 0;
const fresh = new Set(); // tanda yang baru saja muncul

function localStorageOrNull() {
  try {
    return localStorage;
  } catch {
    return null;
  }
}

/* Teks berubah */

const source = new Source(sourcePane, { changed, moved });

const page = new Page(article, {
  toggled(line) {
    const { start, end } = source.state;
    const edit = toggleTask(source.text, line);
    if (edit) source.apply({ ...edit, start, end });
  },
  languageChosen: (line, language) => source.apply(setCodeLanguage(source.text, line, language)),
  jumped: (line) => !isNarrow() && source.goToLine(line),
});

const scroll = syncScroll(source, page, sourcePane, resultPane);

function changed(how) {
  doc = read(source.text);
  const lines = source.paint(paintSource(doc));
  const result = render(doc, { interactive: true });
  page.show(result.blocks, { quiet: how === "load" });
  if (how === "type" || how === "edit") greet(lines);
  celebrate(result.tasks, how);
  describe();
  if (how !== "load") {
    typedAt = Date.now();
    saveSoon();
    if (document.activeElement === source.area) source.revealCaret();
    if (!isNarrow()) scroll.follow("sumber");
  }
  $("#urungkan").disabled = !source.history.past.length;
  $("#ulangi").disabled = !source.history.future.length;
  moved();
  fresh.clear();
}

/** Jeli yang tandanya baru muncul di baris yang berubah melompat, dan warnanya menyiram halaman. */
function greet({ before, after }) {
  const count = (lines, kind) => lines.join("").split(`mark-${kind}"`).length;
  for (const { kind } of [...MARKS, { kind: "rule" }]) {
    if (count(after, kind) <= count(before, kind)) continue;
    fresh.add(kind);
    if (kind === "rule") divider.wiggle();
    else gang.hop(kind);
    if (kind === "bold") quest("bold");
  }
}

/** Semua tugas selesai: hujan jeli, sekali saja sampai ada tugas yang terbuka lagi. */
function celebrate({ done, total }, how) {
  const complete = total >= 3 && done === total;
  if (complete && !allDone && how !== "load") {
    gang.cheer();
    rain(stage);
  }
  allDone = complete;
}

function quest(name) {
  if (finishQuest(source.text, name)) {
    setTimeout(() => source.amend((text) => finishQuest(text, name)), 500);
  }
}

function describe() {
  const title = titleOf(source.text);
  const words = countWords(source.text);
  $("#judul").textContent = title;
  const length = words
    ? `${words.toLocaleString("id-ID")} kata, ${readingTime(words)}`
    : "masih kosong";
  $("#hitungan").textContent = length;
  $("#buka-dokumen").setAttribute("aria-label", `Dokumen: ${title}, ${length}`);
  document.title = `${title} - Jeli`;
}

/* Kursor pindah */

function moved() {
  const { end } = source.state;
  const line = source.text.slice(0, end).split("\n").length - 1;
  const marks = marksAt(doc, end);
  const block = marks.findLast((kind) => COLOURING.includes(kind)) ?? null;
  const level = doc.blocks.find((entry) => entry.start <= line && line < entry.end)?.level;
  gang.setActive(marks, level);
  if (block && fresh.has(block)) pour(block, gang.centreOf(block));
  else if (source.text.split("\n")[line].trim()) drift(block);
  tint(block);
  if (document.activeElement === source.area) {
    const caret = source.caretRect();
    stage.lookAt(caret.left, caret.top + 14);
  }
  point(line);
}

let tinted = null;

/** Warna kursor. Hanya saat berganti, karena mengubahnya berarti menghitung ulang gaya semua baris. */
function tint(kind) {
  if (kind === tinted) return;
  tinted = kind;
  const colour = kind ? css(FLAVOURS[kind].ink) : "var(--ink)";
  for (const element of [source.area, article]) element.style.setProperty("--caret", colour);
}

/** Garis kecil di hasil yang menunjukkan bagian yang sedang ditulis. */
function point(line) {
  const entry = page.entryAtLine(line);
  const shown = Boolean(entry) && document.activeElement === source.area;
  marker.classList.toggle("shown", shown);
  if (!shown) return;
  marker.style.top = `${entry.node.offsetTop + entry.content.offsetTop}px`;
  marker.style.height = `${entry.content.offsetHeight}px`;
}

source.area.addEventListener("focus", moved);
source.area.addEventListener("blur", () => marker.classList.remove("shown"));

/* Jeli */

const picker = makeTablePicker((size) => use("table", size));

function use(kind, options) {
  if (!source.mark(kind, options)) gang.refuse(kind);
  source.area.focus({ preventScroll: true });
  source.revealCaret();
}

function aim(kind, x, y) {
  const under = document.elementFromPoint(x, y);
  if (sourcePane.contains(under)) return { line: source.lineAt(y), rect: null };
  const entry = page.entryAt(x, y);
  return entry && { line: page.lineOf(under), entry };
}

const drops = {
  over(kind, x, y) {
    const place = aim(kind, x, y);
    this.leave();
    if (!place) return;
    target.style.setProperty("--flavour", css(FLAVOURS[kind].colour));
    if (place.entry) {
      place.entry.node.style.setProperty("--flavour", css(FLAVOURS[kind].colour));
      place.entry.node.classList.add("aimed");
      return;
    }
    const row = source.layer.children[place.line];
    target.style.top = `${row.offsetTop - 3}px`;
    target.style.height = `${row.offsetHeight + 6}px`;
    target.classList.add("shown");
  },
  leave() {
    target.classList.remove("shown");
    $(".aimed", article)?.classList.remove("aimed");
  },
  /** Titik mendaratnya, atau null kalau jelinya harus pulang. */
  drop(kind, x, y) {
    const place = aim(kind, x, y);
    if (!place) return null;
    const rect = place.entry
      ? place.entry.content.getBoundingClientRect()
      : source.lineRect(place.line);
    const edit = applyMarkToLine(source.text, place.line, kind);
    if (!edit) return null;
    setTimeout(
      () => {
        source.apply(edit);
        quest("drop");
        // Di sisi ini tidak ada tombol urungkan, jadi pesannya yang membawanya.
        if (isNarrow() && divider.view === "hasil") {
          toast("Bagian itu sudah diubah.", { action: "Urungkan", run: () => source.undo() });
        }
      },
      calm() ? 0 : 120,
    );
    return {
      x: Math.max(rect.left + 20, Math.min(rect.right - 20, x)),
      y: rect.top + rect.height / 2,
    };
  },
};

const gang = new Gang(stage, $("#toples"), {
  drops,
  tapped(kind, { button, byKeyboard }) {
    if (isNarrow() && divider.view === "hasil") {
      toast("Seret jelinya ke bagian yang mau diubah, atau tekan Tulis dulu.");
      return;
    }
    if (kind === "table") return picker.open(button);
    use(kind);
    if (byKeyboard) button.focus();
  },
});
makeHints($("#toples"));
$(".empty").prepend(lively(stage, "heading", 170).canvas);

/* Susunan halaman */

const divider = new Divider(stage, $("#lembar"), {
  moved: () => point(source.text.slice(0, source.state.end).split("\n").length - 1),
  dragged: () => quest(isNarrow() ? "edge" : "split"),
  switched(view) {
    switcher.dataset.view = view;
    for (const button of switcher.querySelectorAll("button")) {
      button.setAttribute("aria-pressed", button.dataset.view === view);
    }
    if (view === "hasil") source.area.blur();
    scroll.follow(view === "hasil" ? "sumber" : "hasil");
  },
});
switcher.addEventListener("click", ({ target: button }) => {
  if (button.dataset.view && button !== switcher) divider.show(button.dataset.view);
});

makeReorder(page, resultPane, {
  moved(from, to, before) {
    const last = source.text.split("\n").length;
    if (source.apply(moveLines(source.text, from, to, Math.min(before, last)))) quest("move");
  },
});

const logo = makeLogo(stage, $(".logo"));
const fitLogo = () => logo.fit(isNarrow() ? 17.5 : 27);
fitLogo();
onLayoutChange(fitLogo);

// Mata mengikuti tetikus atau sentuhan, kecuali kamu sedang mengetik.
function watch(event) {
  if (Date.now() - typedAt > 1400) stage.lookAt(event.clientX, event.clientY);
}
addEventListener("pointermove", watch);
addEventListener("pointerdown", watch);

$("#urungkan").addEventListener("click", () => source.undo());
$("#ulangi").addEventListener("click", () => source.redo());
$(".urung").addEventListener("mousedown", (event) => event.preventDefault());

// Safari di iPhone tidak mengecilkan halaman saat papan ketiknya terbuka.
visualViewport?.addEventListener("resize", () => {
  root.style.setProperty("--window", `${visualViewport.height}px`);
  scrollTo(0, 0);
});

/* Dokumen */

let saving = 0;
let warned = false;
let unsaved = false;

function save() {
  clearTimeout(saving);
  // Tab lain mungkin menyimpan versi yang lebih baru; jangan ditimpa kalau di sini tidak ada yang berubah.
  if (!unsaved) return;
  unsaved = false;
  const { text, end } = source.state;
  const kept = store.save(store.currentId, { text, flavour, caret: end });
  if (!kept && !warned) toast("Penyimpanan browser penuh. Unduh tulisanmu supaya tidak hilang.");
  warned = !kept;
}

function saveSoon() {
  unsaved = true;
  clearTimeout(saving);
  saving = setTimeout(save, 400);
}

function show(id) {
  const saved = store.read(id);
  store.open(id);
  dress(saved.flavour ?? "heading");
  source.load(saved.text, saved.caret);
  sourcePane.scrollTop = 0;
  resultPane.scrollTop = 0;
}

/** Rasa dokumen: warna aksen di hasil dan di berkas yang diunduh. */
function dress(name) {
  flavour = name;
  article.style.cssText = accent(name);
  tinted = undefined;
}

const documents = makeDocumentsPanel(stage, store, {
  opened(id) {
    show(id);
    if (!isNarrow()) source.area.focus();
  },
});

const exporter = makeExportPanel(stage, {
  current: () => ({ text: source.text, title: titleOf(source.text), flavour }),
  chosen(name) {
    dress(name);
    unsaved = true;
    save();
  },
  taken() {
    gang.cheer();
    rain(stage, 22);
  },
});

$("#buka-dokumen").addEventListener("click", () => {
  save();
  documents.open();
});
$("#buka-unduh").addEventListener("click", () => exporter.open());
for (const panel of document.querySelectorAll(".panel")) {
  panel.addEventListener("click", (event) => {
    if (event.target === panel || event.target.closest("[data-close]")) panel.close();
  });
}
// Dokumen yang sama diubah di tab lain: ikuti, selama di sini tidak ada ketikan yang belum tersimpan.
addEventListener("storage", (event) => {
  if (unsaved || !event.key?.endsWith(store.currentId)) return;
  const saved = store.read(store.currentId);
  if (saved && saved.text !== source.text) source.load(saved.text, saved.caret);
});
addEventListener("pagehide", save);
document.addEventListener("visibilitychange", () => document.hidden && save());

async function openShared() {
  if (!location.hash.startsWith("#d1.")) return;
  const text = await unpackLink(location.hash);
  if (text === null) {
    toast("Tautannya tidak lengkap, jadi tulisannya tidak bisa dibuka.");
    return;
  }
  history.replaceState(null, "", location.pathname + location.search);
  show(store.create({ text, flavour: "link" }));
  toast("Tulisan dari tautan sudah dibuka sebagai dokumen baru.");
}
addEventListener("hashchange", openShared);

/** Dokumen perkenalan dibuka dengan kursor di akhir paragraf pertamanya. */
function greetNewcomer() {
  const text = welcome();
  const id = store.create({ text, flavour: "heading" });
  store.save(id, { caret: text.indexOf("\n\n##") });
  return id;
}

const known = store.currentId ?? store.list()[0]?.id;
show(known ?? greetNewcomer());
// Di HP hanya satu sisi yang tampak. Pengunjung baru melihat hasilnya dulu, bukan teks mentahnya.
if (!known && isNarrow()) divider.show("hasil", { instantly: true });
openShared();
gang.arrive();
if (!isNarrow()) source.area.focus({ preventScroll: true });
root.dataset.ready = "";
