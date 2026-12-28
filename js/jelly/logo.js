// Tulisan "jeli" di pojok kiri atas: empat huruf, empat rasa, masing-masing bisa dicolek.

import { make } from "../dom.js";
import { Jelly } from "./jelly.js";

// Letak tengah tiap huruf, dalam satuan bentuk, dihitung dari tengah tulisan.
const LETTERS = [
  { shape: "letterJ", flavour: "heading", at: -1.5 },
  { shape: "letterE", flavour: "bold", at: -0.42 },
  { shape: "letterL", flavour: "task", at: 0.72 },
  { shape: "letterI", flavour: "ordered", at: 1.5 },
];
const WIDE = 2.6;
const TALL = 3.6;

/** Pasang tulisannya di `box`. `fit(unit)` mengubah ukurannya. */
export function makeLogo(stage, box) {
  const letters = LETTERS.map(({ shape, flavour, at }) => {
    const canvas = make("canvas", { "aria-hidden": "true" });
    box.append(canvas);
    const jelly = new Jelly(shape, canvas, { unit: 27, width: 27, height: 27, flavour });
    const centre = () => {
      const { left, top, width, height } = box.getBoundingClientRect();
      return { x: left + width / 2 + at * jelly.unit, y: top + height / 2 };
    };
    stage.add(jelly, centre);
    return { canvas, jelly, at, centre };
  });

  box.addEventListener("pointerdown", (event) => {
    for (const { jelly, centre } of letters) {
      const { x, y } = centre();
      const [dx, dy] = [(event.clientX - x) / jelly.unit, (y - event.clientY) / jelly.unit];
      // Yang disentuh tertekan, tetangganya ikut bergoyang.
      jelly.body.poke(dx, dy, 1.3 * Math.exp(-Math.abs(dx) * 0.9));
    }
    stage.wake();
  });
  box.addEventListener("click", () => {
    letters.forEach(({ jelly }, i) =>
      setTimeout(() => {
        jelly.body.hop(0.7);
        stage.wake();
      }, i * 70),
    );
  });

  return {
    fit(unit) {
      const [width, height] = [WIDE * unit, TALL * unit];
      for (const { canvas, jelly, at } of letters) {
        jelly.resize({ unit, width, height });
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
        canvas.style.marginLeft = `${at * unit}px`;
      }
      stage.measure();
    },
  };
}
