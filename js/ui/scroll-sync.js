// Menggulung satu kolom ikut menggulung kolom lainnya, disejajarkan blok demi blok.

import { isNarrow } from "../dom.js";

export function syncScroll(source, page, sourcePane, resultPane) {
  let leader = null; // kolom yang sedang digulung pengunjung
  let timer = 0;

  /** Pasangan ketinggian tiap blok: di teks dan di hasil. */
  const pairs = () => {
    const rows = source.layer.children;
    const list = page.blocks.map(({ start, node }) => [
      rows[start]?.offsetTop ?? 0,
      node.offsetTop,
    ]);
    const last = page.blocks.at(-1);
    if (last) {
      const row = rows[Math.min(rows.length, last.end) - 1];
      list.push([row.offsetTop + row.offsetHeight, last.node.offsetTop + last.node.offsetHeight]);
    }
    return [[0, 0], ...list];
  };

  const translate = (list, value, from, to) => {
    const next = list.findIndex((pair) => pair[from] > value);
    if (next < 1) return value - list.at(-1)[from] + list.at(-1)[to];
    const [a, b] = [list[next - 1], list[next]];
    const share = (value - a[from]) / Math.max(1, b[from] - a[from]);
    return a[to] + share * (b[to] - a[to]);
  };

  const follow = (from) => {
    const [pane, other] = from === "sumber" ? [sourcePane, resultPane] : [resultPane, sourcePane];
    // Garis acuannya seperempat dari atas, tempat mata biasanya membaca.
    const line = pane.clientHeight * 0.25;
    const at = Math.min(line, pane.scrollTop * 0.6);
    const [i, j] = from === "sumber" ? [0, 1] : [1, 0];
    other.scrollTop = translate(pairs(), pane.scrollTop + at, i, j) - at;
  };

  const lead = (name) => () => {
    leader = name;
    clearTimeout(timer);
    timer = setTimeout(() => (leader = null), 1200);
  };

  for (const [name, pane] of [
    ["sumber", sourcePane],
    ["hasil", resultPane],
  ]) {
    for (const type of ["wheel", "touchstart", "pointerdown", "keydown"]) {
      pane.addEventListener(type, lead(name), { passive: true });
    }
    pane.addEventListener("scroll", () => leader === name && !isNarrow() && follow(name), {
      passive: true,
    });
  }

  return {
    /** Sejajarkan sekali, misalnya setelah mengetik atau saat berganti sisi di HP. */
    follow,
  };
}
