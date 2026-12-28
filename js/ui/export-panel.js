// Panel unduh: pilih rasa dan latar, lihat hasilnya langsung, lalu bawa pulang.

import { $, isNarrow, make } from "../dom.js";
import { buildPage, fontsFor } from "../export.js";
import { lively } from "../jelly/portrait.js";
import { read } from "../markdown/blocks.js";
import { render } from "../markdown/render.js";
import { MAX_TEXT, packLink } from "../share.js";
import { fileName } from "../words.js";
import { toast } from "./toast.js";

const NAMES = {
  heading: "Jambu",
  image: "Semangka",
  bold: "Jeruk",
  italic: "Mangga",
  strike: "Apel",
  task: "Pandan",
  list: "Mint",
  link: "Soda",
  ordered: "Blueberry",
  code: "Anggur",
  table: "Manggis",
  quote: "Leci",
};
const pageWidth = () => (isNarrow() ? 430 : 900); // lebar halaman di pratinjau sebelum dikecilkan
const LONG_LINK = 6000;

const loaded = new Map();

/** Berkas pendukung diambil sekali, saat pertama dibutuhkan. */
function asset(path, read) {
  if (!loaded.has(path)) {
    const answer = fetch(path).then((response) => {
      if (!response.ok) throw new Error(`${path}: ${response.status}`);
      return read(response);
    });
    answer.catch(() => loaded.delete(path));
    loaded.set(path, answer);
  }
  return loaded.get(path);
}

async function toBase64(response) {
  const bytes = new Uint8Array(await response.arrayBuffer());
  let text = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(text);
}

function save(content, name, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = make("a", { href: url, download: name });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * `current()` memberi `{ text, title, flavour }`. `chosen(flavour)` dipanggil saat rasanya diganti,
 * `taken()` setelah berkasnya diunduh.
 */
export function makeExportPanel(stage, { current, chosen, taken }) {
  const panel = $("#panel-unduh");
  const form = $("form", panel);
  const frame = $("iframe", panel);
  const size = $(".size", panel);
  let html = "";
  let turn = 0;

  // Rasanya dipilih dari jelinya sendiri. Yang terpilih melompat.
  const jellies = new Map();
  for (const [flavour, name] of Object.entries(NAMES)) {
    const { canvas, jelly } = lively(stage, flavour, 52);
    jellies.set(flavour, jelly);
    const input = make("input", { type: "radio", name: "rasa", value: flavour });
    const label = make("span", { class: "hidden" }, name);
    $(".swatches", panel).append(
      make("label", { class: "swatch", title: name }, input, canvas, label),
    );
  }

  const name = (flavour) => ($(".flavour-name", panel).textContent = NAMES[flavour]);

  async function build() {
    const mine = ++turn;
    const { text, title } = current();
    const { rasa: flavour, latar: theme } = Object.fromEntries(new FormData(form));
    const doc = render(read(text));
    const body = doc.blocks.map((block) => block.html).join("\n");
    const needed = form.elements.huruf.checked ? fontsFor(body) : [];
    const [style, ...fonts] = await Promise.all([
      asset("css/document.css", (response) => response.text()),
      ...needed.map((name) => asset(`fonts/${name}.woff2`, toBase64)),
    ]);
    if (mine !== turn) return;
    html = buildPage(
      { title, body, headings: doc.headings, flavour, theme, toc: form.elements.isi.checked },
      { style, fonts: Object.fromEntries(needed.map((name, i) => [name, fonts[i]])) },
    );
    frame.srcdoc = html;
    const kilobytes = Math.max(1, Math.round(new Blob([html]).size / 1024));
    size.textContent = `${kilobytes.toLocaleString("id-ID")} KB`;
  }

  const refresh = () =>
    build().catch(() =>
      toast("Berkas pendukungnya gagal dimuat. Periksa internetmu, lalu coba lagi."),
    );

  const fit = () => {
    const box = frame.parentElement;
    const scale = Math.min(1, box.clientWidth / pageWidth());
    frame.style.width = `${box.clientWidth / scale}px`;
    frame.style.height = `${box.clientHeight / scale}px`;
    frame.style.scale = scale;
  };
  new ResizeObserver(fit).observe(frame.parentElement);

  const copy = (text, done) =>
    navigator.clipboard.writeText(text).then(
      () => toast(done),
      () => toast("Browser ini tidak mengizinkan menyalin otomatis."),
    );

  const actions = {
    async html() {
      await build();
      save(html, fileName(current().title, "html"), "text/html");
      panel.close();
      taken();
    },
    markdown() {
      const { text, title } = current();
      save(text, fileName(title, "md"), "text/markdown");
    },
    async copy() {
      await build();
      await copy(html, "HTML-nya sudah disalin.");
    },
    async link() {
      const { text } = current();
      if (text.length > MAX_TEXT) {
        toast("Tulisannya terlalu panjang untuk jadi tautan. Unduh saja berkasnya.");
        return;
      }
      const packed = await packLink(text);
      const link = `${location.origin}${location.pathname}#${packed}`;
      const warning =
        link.length > LONG_LINK
          ? " Tautannya panjang, sebagian aplikasi chat bisa memotongnya."
          : "";
      await copy(link, `Tautan berisi tulisan ini sudah disalin.${warning}`);
    },
  };

  form.addEventListener("submit", (event) => event.preventDefault());
  form.addEventListener("change", (event) => {
    if (event.target.name === "rasa") {
      const { value } = event.target;
      name(value);
      jellies.get(value).body.hop(0.8);
      stage.wake();
      chosen(value);
    }
    refresh();
  });
  panel.addEventListener("click", (event) => {
    const action = actions[event.target.closest("[data-do]")?.dataset.do];
    if (action) Promise.resolve(action()).catch(refresh);
  });

  return {
    open() {
      const { flavour } = current();
      form.elements.rasa.value = flavour;
      name(flavour);
      panel.showModal();
      stage.measure();
      fit();
      refresh();
    },
  };
}
