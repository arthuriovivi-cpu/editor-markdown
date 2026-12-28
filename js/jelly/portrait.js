// Jeli kecil di luar toples: penanda warna di panel, dan teman di dokumen yang masih kosong.

import { make } from "../dom.js";
import { Jelly } from "./jelly.js";

function sit(kind, size) {
  const canvas = make("canvas", { "aria-hidden": "true" });
  canvas.style.width = `${size}px`;
  canvas.style.height = `${size}px`;
  // Kanvasnya lebih besar dari badannya, supaya ada ruang saat bergoyang.
  return {
    canvas,
    jelly: new Jelly(kind, canvas, { unit: size * 0.36, width: size, height: size }),
  };
}

/** Jeli yang diam, untuk daftar yang isinya banyak. */
export function still(stage, kind, size) {
  const { canvas, jelly } = sit(kind, size);
  jelly.look(60, 90);
  jelly.settle();
  stage.ready.then(() => jelly.draw(stage.painter, 2));
  return canvas;
}

/** Jeli yang hidup selama kanvasnya terlihat. Hasilnya `{ canvas, jelly }`. */
export function lively(stage, kind, size) {
  const seat = sit(kind, size);
  stage.add(seat.jelly, () => {
    if (!seat.canvas.offsetParent) return null;
    const box = seat.canvas.getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  });
  return seat;
}
