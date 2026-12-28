// Laci dokumen: membuka, membuat, dan menghapus dokumen yang tersimpan di browser ini.

import { $, icon, make } from "../dom.js";
import { FLAVOURS, css } from "../jelly/flavours.js";
import { lively, still } from "../jelly/portrait.js";
import { STARTS } from "../welcome.js";
import { ago } from "../words.js";
import { toast } from "./toast.js";

const BIGGEST = 1_000_000; // byte

/** Isi berkas teks, atau null kalau ternyata gambar atau berkas biner lain. */
function readText(buffer) {
  const decode = (encoding) => new TextDecoder(encoding, { fatal: true }).decode(buffer);
  let text;
  try {
    text = decode("utf-8");
  } catch {
    text = decode("windows-1252"); // berkas lama dari Notepad
  }
  // Karakter kendali selain tab dan ganti baris tidak pernah ada di berkas teks.
  // eslint-disable-next-line no-control-regex
  return /[\0-\x08\x0e-\x1f]/.test(text) ? null : text.replace(/\r\n?/g, "\n");
}

/** `opened(id)` dipanggil saat dokumen lain dipilih atau dibuat. */
export function makeDocumentsPanel(stage, store, { opened }) {
  const panel = $("#panel-dokumen");
  const starts = $(".starts", panel);
  const list = $(".docs", panel);

  const open = (id) => {
    panel.close();
    opened(id);
  };

  const row = ({ id, title, updated, words, flavour }) => {
    const main = make(
      "button",
      { type: "button", class: "doc", "aria-current": id === store.currentId && "true" },
      still(stage, flavour in FLAVOURS ? flavour : "heading", 40),
      make("b", {}, title),
      make("small", {}, `${ago(updated)}, ${words} kata`),
    );
    main.addEventListener("click", () => open(id));
    const remove = make(
      "button",
      { type: "button", class: "round", "aria-label": `Hapus ${title}` },
      icon("hapus"),
    );
    remove.addEventListener("click", () => drop(id, title));
    return make("li", {}, main, remove);
  };

  const fill = () => list.replaceChildren(...store.list().map(row));

  const drop = (id, title) => {
    const gone = store.remove(id);
    if (id === store.currentId || !store.currentId) {
      const next = store.list()[0]?.id ?? store.create({ flavour: "heading" });
      store.open(next);
      opened(next);
    }
    fill();
    toast(`"${title}" dihapus.`, {
      action: "Urungkan",
      run: () => {
        store.restore(gone);
        fill();
      },
      stay: 7000,
    });
  };

  starts.append(
    ...STARTS.map(({ name, note, flavour, text }) => {
      const { canvas, jelly } = lively(stage, flavour, 74);
      const button = make(
        "button",
        { type: "button", class: "start", style: `--tint:${css(FLAVOURS[flavour].ground)}` },
        canvas,
        make("b", {}, name),
        make("small", {}, note),
      );
      button.addEventListener("pointerenter", () => {
        jelly.body.hop(0.6);
        stage.wake();
      });
      button.addEventListener("click", () => open(store.create({ text: text(), flavour })));
      return button;
    }),
  );

  const importFile = async (file) => {
    if (!file) return;
    if (file.size > BIGGEST) return toast("Berkasnya terlalu besar. Batasnya 1 MB.");
    const text = readText(await file.arrayBuffer());
    if (text === null) return toast("Itu bukan berkas teks.");
    open(store.create({ text, flavour: "link" }));
  };

  const input = $(".open-file input", panel);
  input.addEventListener("change", () => {
    importFile(input.files[0]);
    input.value = "";
  });

  // Berkas .md juga boleh dijatuhkan di mana saja.
  addEventListener("dragover", (event) => {
    if (event.dataTransfer?.types.includes("Files")) event.preventDefault();
  });
  addEventListener("drop", (event) => {
    if (!event.dataTransfer?.files.length) return;
    event.preventDefault();
    importFile(event.dataTransfer.files[0]);
  });

  return {
    open() {
      fill();
      panel.showModal();
      stage.measure();
    },
  };
}
