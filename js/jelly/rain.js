// Hujan jeli kecil untuk merayakan sesuatu yang selesai.

import { calm, make } from "../dom.js";
import { Jelly } from "./jelly.js";
import { MARKS } from "./marks.js";

const SIZE = 74;
const LONG = 3.4; // detik

export function rain(stage, count = 34) {
  if (calm() || document.querySelector("#hujan")) return;
  const sharp = Math.min(devicePixelRatio || 1, 2);
  const canvas = make("canvas", {
    id: "hujan",
    "aria-hidden": "true",
    width: Math.round(innerWidth * sharp),
    height: Math.round(innerHeight * sharp),
  });
  document.body.append(canvas);
  const pen = canvas.getContext("2d");
  pen.scale(sharp, sharp);

  // Tiap jeli dilukis sekali saja, lalu gambarnya dipakai berulang.
  const stamps = MARKS.map(({ kind }) => {
    const stamp = document.createElement("canvas");
    const jelly = new Jelly(kind, stamp, { unit: 24, width: SIZE, height: SIZE });
    jelly.draw(stage.painter, sharp);
    return stamp;
  });
  const drops = Array.from({ length: count }, (_, i) => ({
    stamp: stamps[i % stamps.length],
    x: Math.random() * innerWidth,
    y: -SIZE - Math.random() * innerHeight * 0.9,
    speed: 180 + Math.random() * 260,
    turn: Math.random() * 6,
    spin: (Math.random() - 0.5) * 4,
    flat: 1,
    rate: 0,
    scale: 0.62 + Math.random() * 0.5,
  }));

  let time = 0;
  stage.animate((dt) => {
    time += dt;
    pen.clearRect(0, 0, innerWidth, innerHeight);
    pen.globalAlpha = Math.min(1, (LONG - time) * 2.5);
    for (const drop of drops) {
      drop.speed += 900 * dt;
      drop.y += drop.speed * dt;
      drop.turn += drop.spin * dt;
      drop.rate += ((1 - drop.flat) * 240 - drop.rate * 9) * dt;
      drop.flat += drop.rate * dt;
      const floor = innerHeight - (SIZE * drop.scale) / 2.6;
      if (drop.y > floor && drop.speed > 0) {
        drop.y = floor;
        drop.rate -= Math.min(9, drop.speed / 110);
        drop.speed *= -0.42;
        drop.spin *= 0.6;
      }
      pen.save();
      pen.translate(drop.x, drop.y);
      pen.scale(drop.scale * (2 - drop.flat), drop.scale * drop.flat);
      pen.rotate(drop.turn);
      pen.drawImage(drop.stamp, -SIZE / 2, -SIZE / 2, SIZE, SIZE);
      pen.restore();
    }
    if (time < LONG) return true;
    canvas.remove();
    return false;
  });
}
