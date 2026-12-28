// Toples: dua belas tombol, masing-masing dihuni satu jeli. Jelinya bisa diketuk, dicolek, atau
// ditarik sampai lepas lalu dijatuhkan ke tulisan.

import { calm, isNarrow, make } from "../dom.js";
import { carry } from "./carry.js";
import { FLAVOURS, css } from "./flavours.js";
import { Jelly } from "./jelly.js";
import { MARKS } from "./marks.js";

const LEVELS = { 1: 1.16, 2: 1.05, 3: 0.94 };

export class Gang {
  /**
   * @param stage panggung yang melukis semua jeli
   * @param jar elemen toples
   * @param drops tujuan jatuh: `over(kind, x, y)`, `leave()`, `drop(kind, x, y)`
   */
  constructor(stage, jar, { tapped, drops }) {
    this.stage = stage;
    this.jar = jar;
    this.row = jar.querySelector(".row");
    this.drops = drops;
    this.tapped = tapped;
    this.active = new Set();
    this.seats = new Map(MARKS.map((mark) => [mark.kind, this.#seat(mark)]));
    this.row.addEventListener("scroll", () => stage.measure(), { passive: true });
    this.#rove();
    new ResizeObserver(() => this.#fit()).observe(jar);
    this.#fit();
  }

  #seat({ kind, label }) {
    const canvas = make("canvas", { "aria-hidden": "true" });
    const button = make(
      "button",
      { type: "button", class: "jelly", "data-kind": kind, "aria-pressed": "false" },
      canvas,
      make("span", { class: "label" }, label),
    );
    button.style.setProperty("--flavour", css(FLAVOURS[kind].colour));
    button.style.setProperty("--flavour-ink", css(FLAVOURS[kind].ink));
    this.row.append(button);
    const jelly = new Jelly(kind, canvas, { unit: 30, width: 100, height: 100 });
    const seat = { kind, button, canvas, jelly, label };
    this.stage.add(jelly, () => this.#centre(seat));
    this.#handle(seat);
    return seat;
  }

  /** Tab masuk ke toples sekali, lalu panah kiri dan kanan berpindah jeli. */
  #rove() {
    const buttons = [...this.seats.values()].map(({ button }) => button);
    const reach = (chosen) => {
      for (const button of buttons) button.tabIndex = button === chosen ? 0 : -1;
    };
    reach(buttons[0]);
    this.row.addEventListener("focusin", (event) => reach(event.target.closest(".jelly")));
    this.row.addEventListener("keydown", (event) => {
      const index = buttons.indexOf(document.activeElement);
      const next = {
        ArrowLeft: index - 1,
        ArrowRight: index + 1,
        Home: 0,
        End: buttons.length - 1,
      }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      buttons.at(next % buttons.length).focus();
    });
  }

  /** Titik tengah jeli di layar; null kalau tergulung keluar layar. */
  #centre({ button }) {
    const box = button.getBoundingClientRect();
    if (box.right < -40 || box.left > innerWidth + 40) return null;
    return { x: box.left + box.width / 2, y: box.top + this.seat / 2 };
  }

  #fit() {
    const [{ canvas: sample }] = this.seats.values();
    this.seat = parseFloat(getComputedStyle(sample).top); // --seat dalam piksel
    const unit = this.seat * 0.425;
    const [width, height] = [this.seat * 1.72, this.seat * 1.72];
    for (const { canvas, jelly } of this.seats.values()) {
      jelly.resize({ unit, width, height });
      // Kaki jeli (y = -1) tepat di tepi lembar, tenggelam 2 piksel supaya tampak menempel.
      canvas.style.cssText = `width:${width}px;height:${height}px;margin:${-(height / 2 + unit - 2)}px 0 0 ${-width / 2}px`;
    }
    this.stage.measure();
  }

  #handle(seat) {
    const { button, jelly, kind } = seat;
    const { body } = jelly;
    let carried = false;

    button.addEventListener("pointerdown", (event) => {
      if (event.button || !event.isPrimary) return;
      carried = false;
      const place = this.#centre(seat);
      const { clientX: x, clientY: y, pointerId, pointerType } = event;
      const loose = pointerType === "touch" ? 30 : 24; // sejauh ini, jelinya lepas
      const held = new AbortController();

      const letGo = () => {
        held.abort();
        body.pull = null;
        body.tall.goal = 1;
        this.stage.wake();
      };
      const listen = (type, listener) =>
        addEventListener(type, (next) => next.pointerId === pointerId && listener(next), {
          signal: held.signal,
        });

      listen("pointermove", (next) => {
        const [dx, dy] = [next.clientX - x, next.clientY - y];
        const far = Math.hypot(dx, dy);
        if (far < 5) return;
        if (far < loose) {
          body.tall.goal = 1;
          body.pull = { x: (dx / jelly.unit) * 1.3, y: (-dy / jelly.unit) * 1.3 };
          this.stage.wake();
          return;
        }
        letGo();
        carried = true;
        this.#lift(seat, next);
      });
      listen("pointerup", letGo);
      listen("pointercancel", letGo);

      body.poke((x - place.x) / jelly.unit, (place.y - y) / jelly.unit);
      body.tall.goal = 0.8;
      this.stage.wake();
    });

    // Fokus tetap di teks supaya papan ketik HP tidak menutup.
    button.addEventListener("mousedown", (event) => event.preventDefault());
    button.addEventListener("contextmenu", (event) => event.preventDefault());
    button.addEventListener("click", (event) => {
      if (carried) return;
      body.hop(0.5);
      this.stage.wake();
      this.tapped(kind, { button, byKeyboard: event.detail === 0 });
    });
  }

  #lift(seat, event) {
    const { button, jelly } = seat;
    button.classList.add("away");
    carry(this.stage, {
      kind: seat.kind,
      event,
      unit: jelly.unit,
      home: () => {
        const box = button.getBoundingClientRect();
        return { x: box.left + box.width / 2, y: box.top + this.seat - jelly.unit };
      },
      drops: this.drops,
      back: (landed) => {
        button.classList.remove("away");
        if (calm()) return this.stage.wake();
        if (landed) {
          jelly.body.size.value = 0.05;
          jelly.body.tall.speed = 6;
        } else {
          jelly.body.tall.speed = -7;
          jelly.body.poke(0, 1, 0.8);
        }
        this.stage.wake();
      },
    });
  }

  /** Bangunkan jeli yang tandanya sedang dipakai di tempat kursor. */
  setActive(kinds, level) {
    for (const [kind, { button, jelly }] of this.seats) {
      const active = kinds.includes(kind);
      jelly.body.size.goal = active ? (kind === "heading" && LEVELS[level]) || 1.13 : 1;
      if (active === this.active.has(kind)) continue;
      button.setAttribute("aria-pressed", active);
      if (active) this.active.add(kind);
      else this.active.delete(kind);
    }
    this.stage.wake();
  }

  hop(kind, power = 0.9) {
    this.seats.get(kind)?.jelly.body.hop(power);
    this.stage.wake();
  }

  /** Tidak bisa dipakai di sini: jelinya menggeleng. */
  refuse(kind) {
    this.seats.get(kind).jelly.body.lean.speed = 9;
    this.stage.wake();
  }

  /** Semua melompat, berurutan dari kiri. */
  cheer() {
    [...this.seats.keys()].forEach((kind, i) => setTimeout(() => this.hop(kind, 1.3), i * 45));
  }

  /**
   * Muncul satu per satu saat halaman pertama dibuka: jatuh dari atas, atau di HP menyembul dari
   * raknya, karena di sana ruang di atas toples terpotong lembar tulisan.
   */
  async arrive() {
    if (calm()) return;
    const bodies = [...this.seats.values()].map(({ jelly }) => jelly.body);
    if (isNarrow()) for (const body of bodies) body.size.value = 0;
    else bodies.forEach((body, i) => Object.assign(body, { lift: 5 + i * 1.1, rise: -2 }));
    await this.stage.ready;
    if (!isNarrow()) return;
    bodies.forEach((body, i) => {
      body.size.goal = 0;
      setTimeout(() => {
        body.size.goal = 1;
        body.hop(0.8);
        this.stage.wake();
      }, i * 70);
    });
  }

  centreOf(kind) {
    const seat = this.seats.get(kind);
    return seat ? this.#centre(seat) : null;
  }
}
