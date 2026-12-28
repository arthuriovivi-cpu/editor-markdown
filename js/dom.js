// Pembantu kecil untuk urusan halaman.

export const $ = (selector, root = document) => root.querySelector(selector);

/** Buat elemen: make("button", { type: "button", class: "round" }, "isi"). */
export function make(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (value === true) node.setAttribute(name, "");
    else if (value !== false && value != null) node.setAttribute(name, value);
  }
  node.append(...children);
  return node;
}

/** Ikon garis dari sprite di index.html. */
export function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("aria-hidden", "true");
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  use.setAttribute("href", `#ikon-${name}`);
  svg.append(use);
  return svg;
}

const still = matchMedia("(prefers-reduced-motion: reduce)");
const narrow = matchMedia("(max-width: 819px)");

/** Pengunjung meminta gerakan dikurangi. */
export const calm = () => still.matches;

/** Layar sempit: teks dan hasilnya bergantian, tidak berdampingan. */
export const isNarrow = () => narrow.matches;

export const onLayoutChange = (listener) => narrow.addEventListener("change", listener);
