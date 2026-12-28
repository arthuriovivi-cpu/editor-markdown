// Menyeret satu blok ke tempat lain. Blok lain menyingkir, lalu baris Markdown-nya ikut pindah.

const EDGE = 70; // dekat tepi kolom, halamannya ikut menggulung

/** `moved(from, to, before)`: baris [from, to) pindah ke depan baris `before`. */
export function makeReorder(page, pane, { moved }) {
  const { article } = page;
  let drag = null;

  const gap = () => {
    const { entry, index, height } = drag;
    const centre = entry.node.offsetTop + drag.shift + entry.node.offsetHeight / 2;
    let to = page.blocks.findIndex((other) => {
      return other !== entry && other.node.offsetTop + other.node.offsetHeight / 2 > centre;
    });
    if (to < 0) to = page.blocks.length;
    drag.to = to > index ? to - 1 : to;
    page.blocks.forEach((other, i) => {
      if (other === entry) return;
      const down = i >= drag.to && i < index ? height : 0;
      const up = i <= drag.to && i > index ? -height : 0;
      other.node.style.translate = down || up ? `0 ${down + up}px` : "";
    });
  };

  const follow = () => {
    drag.shift = drag.y - drag.startY + pane.scrollTop - drag.startScroll;
    drag.entry.node.style.translate = `0 ${drag.shift}px`;
    gap();
  };

  const roll = () => {
    if (!drag) return;
    const box = pane.getBoundingClientRect();
    const near = Math.min(0, drag.y - box.top - EDGE) + Math.max(0, drag.y - box.bottom + EDGE);
    if (near) {
      pane.scrollTop += near * 0.16;
      follow();
    }
    requestAnimationFrame(roll);
  };

  const lift = (entry, event) => {
    const style = getComputedStyle(entry.content.firstElementChild ?? entry.node);
    const space = Math.max(parseFloat(style.marginBottom), parseFloat(style.marginTop)) || 0;
    drag = {
      entry,
      index: page.blocks.indexOf(entry),
      to: page.blocks.indexOf(entry),
      height: entry.node.offsetHeight + space,
      startY: event.clientY,
      y: event.clientY,
      startScroll: pane.scrollTop,
      shift: 0,
    };
    article.classList.add("sorting");
    entry.node.classList.add("lifted");
    requestAnimationFrame(roll);
  };

  const place = (entry, to) => {
    const index = page.blocks.indexOf(entry);
    if (to === index || to < 0 || to >= page.blocks.length) return;
    const next = page.blocks[to > index ? to + 1 : to];
    moved(entry.start, entry.end, next ? next.start : Infinity);
  };

  /** Letakkan di tempat barunya, atau kembalikan kalau `to` tempat asalnya. */
  const drop = (to = drag?.to) => {
    if (!drag) return;
    const { entry } = drag;
    drag = null;
    article.classList.remove("sorting");
    entry.node.classList.remove("lifted");
    for (const { node } of page.blocks) node.style.translate = "";
    place(entry, to);
  };

  const entryOf = (grip) => page.blocks.find(({ node }) => node === grip.parentElement);

  article.addEventListener("pointerdown", (event) => {
    const grip = event.target.closest(".grip");
    if (!grip || event.button) return;
    grip.setPointerCapture(event.pointerId);
    lift(entryOf(grip), event);
  });
  article.addEventListener("pointermove", (event) => {
    if (!drag) return;
    drag.y = event.clientY;
    follow();
  });
  article.addEventListener("pointerup", () => drop());
  article.addEventListener("pointercancel", () => drop(drag?.index));
  addEventListener("blur", () => drop(drag?.index));
  addEventListener("keydown", (event) => event.key === "Escape" && drop(drag?.index));

  // Tanpa menyeret: fokus ke titik-titiknya, lalu panah atas atau bawah.
  article.addEventListener("keydown", (event) => {
    const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];
    const grip = event.target.closest(".grip");
    if (!step || !grip) return;
    event.preventDefault();
    const entry = entryOf(grip);
    const to = page.blocks.indexOf(entry) + step;
    place(entry, to);
    page.blocks[Math.max(0, Math.min(page.blocks.length - 1, to))].node
      .querySelector(".grip")
      .focus();
  });
}
