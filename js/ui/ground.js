// Warna latar halaman ikut tanda yang sedang dipakai. Tanda yang baru dipasang menyiramkan warnanya
// dari jelinya. Kalau kursor cuma lewat, warnanya menunggu dulu lalu berganti pelan, supaya
// menelusuri dokumen tidak membuat pusing.

import { $, calm } from "../dom.js";
import { FLAVOURS, css, toHex } from "../jelly/flavours.js";

const PLAIN = FLAVOURS.rule.ground;
const STAY = 900; // milidetik kursor harus menetap sebelum warnanya ikut

const wash = $("#siraman");
const bar = $('meta[name="theme-color"]');
const root = document.documentElement;

let shown = PLAIN;
let timer = 0;
let flow = null;

function fill(colour) {
  flow = null;
  wash.style.visibility = "hidden";
  root.style.setProperty("--ground", css(colour));
}

/** `from`: titik asal siraman. Tanpa itu, warnanya memudar pelan. */
function change(colour, from) {
  if (colour === shown) return;
  if (flow) {
    // Yang sebelumnya belum selesai: langsung tuntaskan.
    flow.onfinish = null;
    flow.cancel();
    fill(shown);
  }
  shown = colour;
  bar.content = toHex(colour);
  if (calm()) return fill(colour);
  wash.style.background = css(colour);
  wash.style.visibility = "visible";
  if (from) {
    const [width, height] = [
      Math.max(from.x, innerWidth - from.x),
      Math.max(from.y, innerHeight - from.y),
    ];
    const circle = (radius) => `circle(${radius}px at ${from.x}px ${from.y}px)`;
    flow = wash.animate(
      { clipPath: [circle(0), circle(Math.hypot(width, height))] },
      { duration: 620, easing: "cubic-bezier(.3,.1,.2,1)" },
    );
  } else {
    flow = wash.animate({ opacity: [0, 1] }, { duration: 450, easing: "ease-out" });
  }
  flow.onfinish = () => fill(colour);
}

const groundOf = (kind) => FLAVOURS[kind]?.ground ?? PLAIN;

/** Tandanya baru dipasang: siram dari titik `from`. */
export function pour(kind, from) {
  clearTimeout(timer);
  change(groundOf(kind), from);
}

/** Kursor lewat di bagian yang memakai tanda ini. */
export function drift(kind) {
  clearTimeout(timer);
  timer = setTimeout(() => change(groundOf(kind)), STAY);
}
