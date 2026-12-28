// Satu jeli di layar: tubuhnya, arah pandangnya, kelopak matanya, dan kanvas tempat ia dilukis.

import { Body, Spring } from "./body.js";
import { FLAVOURS, toLinear } from "./flavours.js";
import { SHAPES } from "./shapes.js";

const DEPTH = 260; // seberapa jauh di depan layar benda yang dipandang, dalam piksel

const limit = (value, most) => Math.max(-most, Math.min(most, value));

export class Jelly {
  /** `unit` = piksel untuk satu satuan bentuk; badannya setinggi 2 satuan. */
  constructor(name, canvas, { unit, width, height, flavour = name }) {
    this.canvas = canvas;
    this.pen = canvas.getContext("2d");
    this.shape = SHAPES[name];
    this.body = new Body(this.shape);
    this.yaw = new Spring(0, 90, 13);
    this.pitch = new Spring(0, 90, 13);
    this.lids = new Spring(0, 900, 46);
    this.gaze = { x: 0, y: -0.2, goalX: 0, goalY: -0.2 };
    this.colours = Object.fromEntries(
      Object.entries(FLAVOURS[flavour]).map(([tone, value]) => [tone, toLinear(value)]),
    );
    this.stale = true;
    this.resize({ unit, width, height });
  }

  resize({ unit, width, height }) {
    Object.assign(this, { unit, width, height });
    this.sharp = 0;
    this.stale = true;
  }

  /** Pandang titik yang jaraknya `dx`, `dy` piksel dari tengah badan. */
  look(dx, dy) {
    const far = Math.hypot(dx, dy, DEPTH);
    const [x, y] = [dx / far, -dy / far];
    const most = Math.min(1, 0.62 / Math.hypot(x, y));
    this.gaze.goalX = x * most;
    this.gaze.goalY = y * most;
    this.yaw.goal = -limit(dx / DEPTH, 1.2) * 0.34;
    this.pitch.goal = -limit(dy / DEPTH, 1.2) * 0.2;
  }

  blink() {
    if (this.lids.goal > 0.5) return;
    const rest = this.lids.goal;
    this.lids.goal = 1.25;
    this.stale = true;
    setTimeout(() => (this.lids.goal = Math.min(rest, this.lids.goal)), 95);
  }

  /** Tertidur: kelopak menutup dan badannya sedikit turun. */
  doze() {
    this.lids.goal = 1.2;
    this.body.tall.goal = 0.92;
    this.gaze.goalY = -0.3;
  }

  rouse() {
    this.lids.goal = 0;
    this.body.tall.goal = 1;
  }

  /** Langsung ke posisi akhir, untuk pengunjung yang meminta gerakan dikurangi. */
  settle() {
    const { body, gaze } = this;
    const before = [this.yaw, this.pitch, this.lids, body.tall, body.lean, body.size];
    const moved = before.some((spring) => spring.value !== spring.goal);
    for (const spring of before) spring.settle();
    Object.assign(gaze, { x: gaze.goalX, y: gaze.goalY });
    body.calm();
    this.stale ||= moved;
    return false;
  }

  /** Majukan waktu. Hasilnya true selama masih ada yang bergerak. */
  step(dt) {
    this.body.step(dt);
    this.yaw.step(dt);
    this.pitch.step(dt);
    this.lids.step(Math.min(dt, 0.02));
    const { gaze } = this;
    const near = 1 - Math.exp(-dt * 16);
    gaze.x += (gaze.goalX - gaze.x) * near;
    gaze.y += (gaze.goalY - gaze.y) * near;
    const looking = Math.abs(gaze.goalX - gaze.x) + Math.abs(gaze.goalY - gaze.y) > 0.004;
    const turning = [this.yaw, this.pitch, this.lids].some((spring) => !spring.resting);
    return looking || turning || !this.body.resting;
  }

  draw(painter, sharpness) {
    const [width, height] = [this.width, this.height].map((size) => Math.round(size * sharpness));
    if (this.sharp !== sharpness) {
      this.sharp = sharpness;
      this.canvas.width = width;
      this.canvas.height = height;
    }
    painter.paint(this.#pose(), width, height, this.unit * sharpness);
    this.pen.clearRect(0, 0, width, height);
    this.pen.drawImage(painter.canvas, 0, 0, width, height, 0, 0, width, height);
    this.canvas.style.transform = `translateY(${(-this.body.lift * this.unit).toFixed(1)}px)`;
    this.stale = false;
  }

  #pose() {
    const [cosY, sinY] = [Math.cos(this.yaw.value), Math.sin(this.yaw.value)];
    const [cosX, sinX] = [Math.cos(this.pitch.value), Math.sin(this.pitch.value)];
    // Matriks (per kolom) yang memindahkan arah di layar ke arah di badan jeli.
    const turn = [cosY, 0, -sinY, sinY * sinX, cosX, cosY * sinX, sinY * cosX, -sinX, cosY * cosX];
    const { x, y } = this.gaze;
    const z = Math.sqrt(Math.max(0, 1 - x * x - y * y));
    return {
      ...this.colours,
      turn,
      gaze: [0, 1, 2].map((row) => turn[row] * x + turn[row + 3] * y + turn[row + 6] * z),
      lids: Math.max(0, this.lids.value),
      blend: this.shape.blend,
      tubes: this.body.tubes(),
      eyes: this.body.eyes(),
    };
  }
}
