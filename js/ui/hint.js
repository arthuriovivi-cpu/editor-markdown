// Balon petunjuk di bawah jeli yang ditunjuk tetikus atau difokus papan ketik.

import { make } from "../dom.js";
import { MARKS } from "../jelly/marks.js";

const canHover = matchMedia("(hover: hover)");

export function makeHints(jar) {
  const bubble = make("div", { class: "hint", role: "tooltip", id: "petunjuk" });
  document.body.append(bubble);
  let timer = 0;

  let described = null;

  const hide = () => {
    clearTimeout(timer);
    bubble.classList.remove("shown");
    described?.removeAttribute("aria-describedby");
  };

  const show = (button) => {
    const mark = MARKS.find(({ kind }) => kind === button.dataset.kind);
    bubble.innerHTML = [mark.hint, mark.keys].filter(Boolean).join("<br>");
    const box = button.getBoundingClientRect();
    const [width, height] = [bubble.offsetWidth, bubble.offsetHeight];
    const middle = box.left + box.width / 2;
    const left = Math.max(10, Math.min(innerWidth - width - 10, middle - width / 2));
    const below = box.bottom + height + 20 < innerHeight;
    bubble.style.translate = `${left}px ${below ? box.bottom + 8 : box.top - height - 8}px`;
    bubble.style.setProperty("--beak", `${middle - left}px`);
    bubble.classList.add("shown");
    described?.removeAttribute("aria-describedby");
    button.setAttribute("aria-describedby", bubble.id);
    described = button;
  };

  jar.addEventListener("pointerover", (event) => {
    const button = event.target.closest(".jelly");
    if (!button || event.pointerType !== "mouse" || !canHover.matches) return;
    clearTimeout(timer);
    // Kalau balonnya sudah terbuka, pindah ke jeli sebelahnya tanpa menunggu.
    timer = setTimeout(() => show(button), bubble.classList.contains("shown") ? 40 : 420);
  });
  jar.addEventListener("pointerleave", hide, true);
  jar.addEventListener(
    "pointerout",
    (event) => !event.relatedTarget?.closest?.(".jelly") && hide(),
  );
  jar.addEventListener("pointerdown", hide);
  jar.addEventListener("focusin", (event) => {
    if (event.target.matches(".jelly:focus-visible")) show(event.target);
  });
  jar.addEventListener("focusout", hide);
  addEventListener("keydown", (event) => event.key === "Escape" && hide());
}
