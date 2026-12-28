// Pembagi kolom. Di layar lebar ia mengatur lebar kiri dan kanan. Di HP ia menyeret hasilnya masuk
// dari kanan, dengan tepi yang melentur di dekat jari. Pegangannya jeli `---`.

import { calm, isNarrow, make, onLayoutChange } from "../dom.js";
import { Spring } from "../jelly/body.js";
import { Jelly } from "../jelly/jelly.js";

const LEAST = 0.24; // bagian tersempit sebuah kolom di layar lebar
const REACH = 150; // setinggi ini garisnya ikut melentur, ke atas dan ke bawah pegangan
const SVG = "http://www.w3.org/2000/svg";

/** Satu sisi pita: lurus, lalu melentur sejauh `bend` di sekitar `middle`. */
function sideOf(x, bend, middle, height, upwards = false) {
  const points = [
    [x, 0],
    [x, middle - REACH],
    [x, middle - REACH * 0.55],
    [x + bend, middle - REACH * 0.45],
    [x + bend, middle],
    [x + bend, middle + REACH * 0.45],
    [x, middle + REACH * 0.55],
    [x, middle + REACH],
    [x, height],
  ].map((point) => point.join(" "));
  if (upwards) points.reverse();
  const [start, near, ...rest] = points;
  const end = rest.pop();
  return `${start} L${near} C${rest.slice(0, 3).join(" ")} C${rest.slice(3).join(" ")} L${end}`;
}

export class Divider {
  /**
   * `moved()` dipanggil saat lebar kolom berubah, `switched(view)` saat HP berganti sisi, dan
   * `dragged()` setelah pengunjung menyeretnya.
   */
  constructor(stage, sheet, { moved, switched, dragged }) {
    this.stage = stage;
    this.sheet = sheet;
    this.handle = sheet.querySelector("#pembagi");
    this.result = sheet.querySelector("#hasil");
    this.source = sheet.querySelector("#sumber");
    this.moved = moved;
    this.switched = switched;
    this.dragged = dragged;
    this.view = "sumber";
    this.split = 0.5;
    this.edge = new Spring(0, 210, 21); // letak tepi di HP, dalam piksel
    this.bend = new Spring(0, 190, 8); // lenturan garisnya
    this.y = 0;
    this.path = document.createElementNS(SVG, "path");
    const svg = document.createElementNS(SVG, "svg");
    svg.append(this.path);
    const canvas = make("canvas", { "aria-hidden": "true" });
    this.handle.append(svg, canvas);
    this.jelly = new Jelly("rule", canvas, { unit: 26, width: 96, height: 96 });
    canvas.style.cssText = "width:96px;height:96px";
    stage.add(this.jelly, () => this.#centre());
    this.#listen();
    new ResizeObserver(() => this.layout()).observe(sheet);
    onLayoutChange(() => this.layout());
    this.layout();
  }

  #centre() {
    const box = this.handle.getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 + this.y };
  }

  layout() {
    const box = this.sheet.getBoundingClientRect();
    this.width = box.width;
    this.height = this.handle.clientHeight;
    if (isNarrow()) {
      this.edge.goal = this.view === "hasil" ? 0 : this.width;
      // Papan ketik yang menutup mengubah ukuran di tengah jalan; biarkan geserannya selesai.
      if (!this.running) this.#arrived();
    } else {
      this.result.style.clipPath = "";
      this.source.inert = false;
      this.result.inert = false;
      this.#splitAt(this.split);
    }
    this.#draw();
    this.stage.measure();
  }

  #splitAt(share) {
    this.split = Math.max(LEAST, Math.min(1 - LEAST, share));
    this.sheet.style.setProperty("--split", `${(this.split * 100).toFixed(2)}%`);
    this.handle.setAttribute("aria-valuenow", Math.round(this.split * 100));
    this.moved();
  }

  /** Pindah sisi di HP: "sumber" atau "hasil". */
  show(view, { instantly = calm() } = {}) {
    const changed = view !== this.view;
    this.view = view;
    if (!isNarrow()) return;
    this.edge.goal = view === "hasil" ? 0 : this.width;
    if (changed) {
      this.y = 0;
      this.switched(view);
    }
    if (instantly) return this.layout();
    if (changed) this.bend.speed += view === "hasil" ? -1500 : 1500;
    this.#run();
  }

  #run() {
    this.source.inert = false;
    this.result.inert = false;
    if (this.running) return;
    this.running = true;
    this.stage.animate((dt) => {
      for (let i = 0; i < 4; i++) {
        this.bend.step(dt / 4);
        if (!this.dragging) this.edge.step(dt / 4);
      }
      if (this.dragging && isNarrow()) {
        this.edge.value = Math.max(0, Math.min(this.width, this.pulled - this.#bent));
      }
      const swinging = Math.abs(this.bend.speed) > 4 || Math.abs(this.bend.value) > 0.4;
      const sliding = isNarrow() && Math.abs(this.edge.goal - this.edge.value) > 0.4;
      if (isNarrow() && !this.dragging && !sliding) this.#arrived();
      this.running = this.dragging || swinging || sliding;
      if (!this.running) this.bend.settle();
      this.#draw();
      return this.running;
    });
  }

  /** Sisi yang tertutup tidak boleh ikut difokus atau dibaca. */
  #arrived() {
    this.edge.settle();
    this.source.inert = this.view === "hasil";
    this.result.inert = this.view !== "hasil";
  }

  get #bent() {
    return Math.max(-90, Math.min(90, this.bend.value));
  }

  #draw() {
    const { handle, jelly, result, width, height } = this;
    const bend = this.#bent;
    const middle = height / 2 + this.y;
    // SVG-nya 60 piksel lebih lebar dari pegangannya di tiap sisi, supaya lenturannya muat.
    const centre = 60 + handle.clientWidth / 2;
    let band = 1;
    let hiding = 0;
    if (isNarrow()) {
      const edge = this.edge.value;
      // Pita warnanya melebar di tengah jalan dan hilang di kedua tepi.
      band = Math.min(16, Math.min(edge, width - edge) * 0.12);
      if (edge > width - 2) hiding = -13;
      else if (edge < 2) hiding = 13;
      handle.style.setProperty("--edge-x", `${edge}px`);
      result.style.clipPath = `inset(0 0 0 ${edge}px)`;
    }
    const left = sideOf(centre - band, bend, middle, height);
    const right = sideOf(centre + band, bend, middle, height, true);
    this.path.setAttribute("d", `M${left} L${right}Z`);
    jelly.canvas.style.left = `calc(50% + ${hiding + bend}px)`;
    jelly.canvas.style.marginTop = `${this.y}px`;
  }

  #listen() {
    const { handle } = this;
    handle.addEventListener("pointerdown", (event) => {
      if (event.button) return;
      handle.setPointerCapture(event.pointerId);
      const box = this.sheet.getBoundingClientRect();
      this.dragging = true;
      this.start = { x: event.clientX, edge: this.edge.value, split: this.split, box };
      this.pulled = this.edge.value;
      this.last = event.clientX;
      this.speed = 0;
      this.jelly.body.poke(0, 0.8, 1);
      this.#run();
    });
    handle.addEventListener("pointermove", (event) => {
      if (!this.dragging) return;
      const { start } = this;
      const step = event.clientX - this.last;
      this.last = event.clientX;
      this.speed = this.speed * 0.7 + step * 0.3;
      // Bagian yang dipegang mendahului, ujung atas dan bawahnya menyusul.
      this.bend.speed += step * (isNarrow() ? 16 : 7);
      if (isNarrow()) {
        this.pulled = start.edge + event.clientX - start.x;
        const y = event.clientY - start.box.top - this.height / 2;
        this.y = Math.max(-this.height / 2 + 60, Math.min(this.height / 2 - 60, y));
      } else {
        this.#splitAt(start.split + (event.clientX - start.x) / start.box.width);
      }
      this.stage.measure();
    });
    const stop = (event) => {
      if (!this.dragging) return;
      this.dragging = false;
      const travelled = Math.abs(event.clientX - this.start.x);
      if (travelled > 20) this.dragged();
      if (!isNarrow()) return this.stage.measure();
      const flung = Math.abs(this.speed) > 3 ? this.speed < 0 : this.edge.value < this.width / 2;
      const tapped = travelled < 6;
      const open = tapped ? this.view !== "hasil" : flung;
      this.show(open ? "hasil" : "sumber");
    };
    handle.addEventListener("pointerup", stop);
    handle.addEventListener("pointercancel", stop);
    handle.addEventListener("dblclick", () => !isNarrow() && this.#splitAt(0.5));
    handle.addEventListener("keydown", (event) => {
      const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
      if (!step) return;
      event.preventDefault();
      if (isNarrow()) this.show(step < 0 ? "hasil" : "sumber");
      else this.#splitAt(this.split + step * 0.03);
      this.stage.measure();
    });
  }

  wiggle() {
    this.jelly.body.hop(0.8);
    this.bend.speed += 900;
    this.#run();
  }
}
