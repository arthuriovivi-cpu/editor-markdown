// Panggung semua jeli: satu kuas dipakai bergantian, dan layar hanya digambar ulang selama ada
// yang bergerak. Kalau perangkatnya kewalahan, ketajamannya turun, lalu pindah ke gambar datar.

import { calm } from "../dom.js";
import { makeFlatPainter } from "./flat.js";
import { makePainter } from "./painter.js";

const FINE = 2; // piksel per piksel layar; di layar biasa kelebihannya menghaluskan kilaunya
const SLOW = 42; // milidetik per bingkai; ponsel hemat daya yang dibatasi 30 fps masih lolos
const NAP = 40_000; // diam selama ini, semua tertidur

// ?jeli=datar atau ?jeli=penuh memaksa salah satu kuas, berguna untuk mencoba keduanya.
const forced = new URLSearchParams(location.search).get("jeli");

export class Stage {
  constructor() {
    this.painter = null; // belum siap: jelinya belum digambar, sisanya sudah bisa dipakai
    this.sharpness = FINE;
    this.members = new Set();
    this.tickers = new Set();
    this.running = false;
    this.asleep = false;
    this.slow = 0;
    this.target = { x: innerWidth / 2, y: innerHeight / 2 };
    this.ready = this.#prepare();
    addEventListener("resize", () => this.measure());
    document.addEventListener("visibilitychange", () => !document.hidden && this.wake());
  }

  async #prepare() {
    const painter = forced === "datar" ? null : await makePainter();
    painter?.canvas.addEventListener("webglcontextlost", () => this.#flatten());
    this.painter = painter ?? makeFlatPainter();
    this.wake();
  }

  /**
   * `where()` mengembalikan titik tengah jeli di layar, atau null kalau sedang tidak terlihat.
   * `flying` untuk jeli yang letaknya berubah tiap bingkai.
   */
  add(jelly, where, { flying = false } = {}) {
    const member = { jelly, where, flying, place: null };
    this.members.add(member);
    this.wake();
    return () => this.members.delete(member);
  }

  /** Panggil `tick(dt)` tiap bingkai selama hasilnya true. */
  animate(tick) {
    this.tickers.add(tick);
    this.wake();
  }

  /** Letak jeli di layar berubah: ukur ulang saat dibutuhkan. */
  measure() {
    for (const member of this.members) member.place = null;
    this.wake();
  }

  /** Semua mata menuju titik ini. */
  lookAt(x, y) {
    this.target = { x, y };
    this.wake();
  }

  wake() {
    clearTimeout(this.nap);
    this.nap = setTimeout(() => this.#doze(), NAP);
    if (this.asleep) {
      this.asleep = false;
      for (const { jelly } of this.members) jelly.rouse();
    }
    this.blinks ??= this.#blinkLater();
    if (!document.hidden) this.#run();
  }

  #doze() {
    this.asleep = true;
    for (const { jelly } of this.members) jelly.doze();
    this.#run();
  }

  #run() {
    if (this.running || !this.painter) return;
    this.running = true;
    this.last = performance.now();
    requestAnimationFrame((now) => this.#frame(now));
  }

  #frame(now) {
    const elapsed = now - this.last;
    this.last = now;
    const dt = Math.min(0.04, Math.max(0.001, elapsed / 1000));
    let busy = false;
    for (const tick of this.tickers) {
      if (tick(dt)) busy = true;
      else this.tickers.delete(tick);
    }
    for (const member of this.members) {
      const { jelly } = member;
      if (member.flying) member.place = null;
      member.place ??= member.where();
      if (!member.place) continue;
      if (!this.asleep) jelly.look(this.target.x - member.place.x, this.target.y - member.place.y);
      const moving = calm() ? jelly.settle() : jelly.step(dt);
      if (!moving && !jelly.stale) continue;
      jelly.draw(this.painter, this.sharpness);
      busy ||= moving;
    }
    if (busy) this.#mind(elapsed);
    this.running = busy && !document.hidden;
    if (this.running) requestAnimationFrame((next) => this.#frame(next));
    else this.slow = 0;
  }

  /** Bingkai yang terus lambat berarti perangkatnya kewalahan. */
  #mind(elapsed) {
    if (forced) return;
    this.slow = Math.max(0, this.slow + (elapsed > SLOW && elapsed < 400 ? 1 : -0.5));
    if (this.slow < 24) return;
    this.slow = 0;
    if (this.sharpness > 1) this.sharpness = Math.max(1, this.sharpness - 0.5);
    else this.#flatten();
  }

  #flatten() {
    this.painter = makeFlatPainter();
    this.sharpness = FINE;
    for (const { jelly } of this.members) jelly.stale = true;
    this.wake();
  }

  /** Berkedip bergantian. Saat semua tertidur, pewaktunya ikut berhenti. */
  #blinkLater() {
    return setTimeout(
      () => {
        this.blinks = null;
        if (this.asleep || document.hidden || calm()) return;
        const members = [...this.members].filter(({ place }) => place);
        members[Math.floor(Math.random() * members.length)]?.jelly.blink();
        this.blinks = this.#blinkLater();
        this.#run();
      },
      700 + Math.random() * 1500,
    );
  }
}
