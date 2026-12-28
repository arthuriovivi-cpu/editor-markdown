// Jeli yang lepas dari toples: mengejar jari seperti ditarik karet, lalu jatuh ke tulisan atau pulang.

import { calm, make } from "../dom.js";
import { FLAVOURS, css } from "./flavours.js";
import { Jelly } from "./jelly.js";

export function carry(stage, { kind, event, unit, home, drops, back }) {
  const touch = event.pointerType === "touch";
  const size = unit * 4.4;
  const canvas = make("canvas", { style: `width:${size}px;height:${size}px` });
  const holder = make("div", { class: "flying", style: `margin:${-size / 2}px` }, canvas);
  document.body.append(holder);

  const jelly = new Jelly(kind, canvas, { unit: unit * 1.12, width: size, height: size });
  const start = home();
  const at = { x: start.x, y: start.y, vx: 0, vy: 0 };
  // Jari menutupi layar, jadi di HP jelinya melayang sedikit di atasnya.
  const above = touch ? 58 : 0;
  let goal = { x: event.clientX, y: event.clientY - above };
  let going = "along"; // along: ikut jari, home: pulang, down: jatuh ke tulisan
  let ended = null;

  const place = () => (holder.style.translate = `${at.x}px ${at.y}px`);
  const remove = stage.add(jelly, () => at, { flying: true });
  jelly.body.poke(0, -1, 1.2);
  place();

  const finish = (landed) => {
    ended = landed;
    remove();
    holder.remove();
    back(landed);
  };

  stage.animate((dt) => {
    if (ended !== null) return false;
    const [stiff, damp] = { along: [420, 24], home: [150, 15], down: [900, 52] }[going];
    const before = [at.vx, at.vy];
    for (let i = 0; i < 4; i++) {
      const step = dt / 4;
      at.vx += ((goal.x - at.x) * stiff - at.vx * damp) * step;
      at.vy += ((goal.y - at.y) * stiff - at.vy * damp) * step;
      at.x += at.vx * step;
      at.y += at.vy * step;
    }
    // Ujung yang jauh dari jari ketinggalan, jadi badannya melar searah gerakan.
    jelly.body.shake.x = ((at.vx - before[0]) / dt / unit) * 0.09;
    jelly.body.shake.y = ((before[1] - at.vy) / dt / unit) * 0.09;
    jelly.body.lean.goal = Math.max(-0.7, Math.min(0.7, -at.vx / 1400));
    place();
    if (going === "home") {
      goal = home();
      const near = Math.hypot(goal.x - at.x, goal.y - at.y);
      if (near < 5 || calm()) finish(false);
    }
    return ended === null;
  });

  const held = new AbortController();
  const listen = (type, listener) => addEventListener(type, listener, { signal: held.signal });
  const mine = (listener) => (next) => next.pointerId === event.pointerId && listener(next);
  const point = (next) => [next.clientX, next.clientY - above * 0.55];

  const move = (next) => {
    goal = { x: next.clientX, y: next.clientY - above };
    stage.lookAt(...point(next));
    drops.over(kind, ...point(next));
  };

  const stop = (landing) => {
    held.abort();
    drops.leave();
    going = landing ? "down" : "home";
    if (!landing) return;
    goal = landing;
    jelly.body.tall.goal = 0.4;
    setTimeout(
      () => {
        splash(kind, landing);
        finish(true);
      },
      calm() ? 0 : 130,
    );
  };

  listen("pointermove", mine(move));
  listen(
    "pointerup",
    mine((next) => stop(drops.drop(kind, ...point(next)))),
  );
  listen(
    "pointercancel",
    mine(() => stop(null)),
  );
  listen("blur", () => stop(null));
  listen("keydown", (key) => {
    if (key.key === "Escape") stop(null);
  });
  move(event);
}

/** Percikan warna di tempat jatuhnya. */
export function splash(kind, { x, y }) {
  if (calm()) return;
  const drop = make("div", { class: "splash", style: `left:${x}px;top:${y}px` });
  drop.style.setProperty("--flavour", css(FLAVOURS[kind].colour));
  document.body.append(drop);
  drop
    .animate(
      [
        { scale: 0.2, opacity: 0.85 },
        { scale: "2.2 1.1", opacity: 0 },
      ],
      { duration: 460, easing: "cubic-bezier(.1,.7,.3,1)" },
    )
    .finished.then(() => drop.remove());
}
