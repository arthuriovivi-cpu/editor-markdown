// Pesan singkat di bawah layar, boleh membawa satu tombol.

import { make } from "../dom.js";

const shelf = make("div", { class: "toasts", role: "status", "aria-live": "polite" });

let timer = 0;

export function toast(message, { action, run, stay = 4200 } = {}) {
  clearTimeout(timer);
  const pill = make("div", { class: "toast" }, message);
  if (action) {
    const button = make("button", { type: "button" }, action);
    button.addEventListener("click", () => {
      run();
      shelf.replaceChildren();
    });
    pill.append(button);
  }
  // Panel yang terbuka menonaktifkan semua di luarnya, jadi pesannya ikut masuk ke dalam panel.
  (document.querySelector("dialog[open]") ?? document.body).append(shelf);
  shelf.replaceChildren(pill);
  timer = setTimeout(() => shelf.replaceChildren(), stay);
}
