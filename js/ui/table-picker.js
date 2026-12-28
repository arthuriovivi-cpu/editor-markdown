// Pilih ukuran tabel dengan menyapu kotak-kotak kecil, atau dengan panah di papan ketik.

import { make } from "../dom.js";

const ROWS = 5;
const COLS = 5;

export function makeTablePicker(chosen) {
  const caption = make("p", { "aria-live": "polite" });
  const cells = Array.from({ length: ROWS * COLS }, (_, i) =>
    make("button", {
      type: "button",
      tabindex: "-1",
      "data-row": Math.floor(i / COLS),
      "data-col": i % COLS,
    }),
  );
  const grid = make("div", { class: "cells" }, ...cells);
  const box = make(
    "div",
    { class: "picker", role: "dialog", "aria-label": "Ukuran tabel", hidden: true },
    grid,
    caption,
  );
  document.body.append(box);
  let [row, col] = [1, 2];

  const paint = () => {
    for (const cell of cells) {
      cell.classList.toggle("on", cell.dataset.row <= row && cell.dataset.col <= col);
      cell.setAttribute(
        "aria-label",
        `${+cell.dataset.row + 1} baris, ${+cell.dataset.col + 1} kolom`,
      );
    }
    caption.textContent = `${row + 1} baris, ${col + 1} kolom`;
  };

  let opener = null;

  const close = () => (box.hidden = true);
  const leave = () => {
    close();
    opener.focus();
  };

  const point = (cell) => {
    [row, col] = [Number(cell.dataset.row), Number(cell.dataset.col)];
    paint();
    cell.focus({ preventScroll: true });
  };

  const under = (event) =>
    document.elementFromPoint(event.clientX, event.clientY)?.closest(".cells button");

  grid.addEventListener("pointermove", (event) => under(event) && point(under(event)));
  grid.addEventListener("pointerdown", (event) => {
    if (event.target.closest("button")) point(event.target.closest("button"));
    if (event.pointerId && grid.hasPointerCapture(event.pointerId))
      grid.releasePointerCapture(event.pointerId);
  });
  grid.addEventListener("click", (event) => {
    if (!event.target.closest("button")) return;
    close();
    chosen({ rows: row + 1, cols: col + 1 });
  });
  box.addEventListener("keydown", (event) => {
    const step = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[
      event.key
    ];
    if (step) {
      event.preventDefault();
      row = Math.max(0, Math.min(ROWS - 1, row + step[0]));
      col = Math.max(0, Math.min(COLS - 1, col + step[1]));
      paint();
      cells[row * COLS + col].focus();
    }
    // Tab melanjutkan perjalanan dari tombol yang membukanya.
    if (event.key === "Escape" || event.key === "Tab") leave();
  });
  addEventListener("pointerdown", (event) => {
    if (
      !box.hidden &&
      !box.contains(event.target) &&
      !event.target.closest?.('[data-kind="table"]')
    )
      close();
  });

  return {
    close,
    /** Buka di dekat tombolnya. */
    open(button) {
      if (!box.hidden) return close();
      opener = button;
      [row, col] = [1, 2];
      paint();
      box.hidden = false;
      const from = button.getBoundingClientRect();
      const left = Math.min(
        innerWidth - box.offsetWidth - 10,
        from.left + from.width / 2 - box.offsetWidth / 2,
      );
      const below = from.bottom + box.offsetHeight + 16 < innerHeight;
      box.style.left = `${Math.max(10, left)}px`;
      box.style.top = `${below ? from.bottom + 6 : from.top - box.offsetHeight - 6}px`;
      box.style.setProperty("--from", below ? "top" : "bottom");
      cells[row * COLS + col].focus({ preventScroll: true });
    },
  };
}
