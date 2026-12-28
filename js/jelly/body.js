// Tubuh jeli: tiap simpul terikat pegas ke tempat asalnya dan ke tetangganya, jadi bisa ditekan,
// ditarik, dan bergoyang. Semua ukuran dalam satuan bentuk (lihat shapes.js), waktu dalam detik.

const STEP = 1 / 120;

/** Satu angka yang mengejar tujuannya seperti pegas. */
export class Spring {
  constructor(value, stiffness, damping) {
    Object.assign(this, { value, goal: value, speed: 0, stiffness, damping });
  }

  step(dt) {
    this.speed += ((this.goal - this.value) * this.stiffness - this.speed * this.damping) * dt;
    this.value += this.speed * dt;
  }

  get resting() {
    return Math.abs(this.speed) < 0.004 && Math.abs(this.goal - this.value) < 0.002;
  }

  settle() {
    this.value = this.goal;
    this.speed = 0;
  }
}

export class Body {
  constructor(shape) {
    this.shape = shape;
    this.nodes = shape.nodes.map(([x, y, z = 0]) => ({ x, y, z, dx: 0, dy: 0, vx: 0, vy: 0 }));
    this.links = shape.tubes.map(([a, b]) => [a, b]);
    this.tall = new Spring(1, 230, 11); // tinggi, 1 = biasa
    this.lean = new Spring(0, 150, 9);
    this.size = new Spring(1, 190, 13);
    this.lift = 0; // jarak dari lantai saat melompat
    this.rise = 0; // kecepatannya
    this.pull = null; // { x, y } saat ditarik jari
    this.shake = { x: 0, y: 0 }; // percepatan saat dibawa terbang
    this.rest = 0;
    this.eyeNodes = shape.eyes.map(([x, y]) => this.#nearest(x, y));
  }

  /** Dua simpul terdekat, supaya mata ikut bergerak bersama badannya. */
  #nearest(x, y) {
    const all = this.shape.nodes.map(([nx, ny], i) => [Math.hypot(nx - x, ny - y) + 0.05, i]);
    const [[a, i], [b, j]] = all.sort(([one], [two]) => one - two);
    return { i, j, share: b / (a + b) };
  }

  step(dt) {
    this.rest += Math.min(dt, 0.05);
    while (this.rest >= STEP) {
      this.#advance(STEP);
      this.rest -= STEP;
    }
  }

  #advance(dt) {
    this.tall.step(dt);
    this.lean.step(dt);
    this.size.step(dt);
    for (const [a, b] of this.links) {
      const [one, two] = [this.nodes[a], this.nodes[b]];
      const [fx, fy] = [(two.dx - one.dx) * 200 * dt, (two.dy - one.dy) * 200 * dt];
      one.vx += fx;
      one.vy += fy;
      two.vx -= fx;
      two.vy -= fy;
    }
    for (const node of this.nodes) {
      const height = Math.max(0, (node.y + 1) / 2);
      const goalX = this.pull ? this.pull.x * height : 0;
      const goalY = this.pull ? this.pull.y * height : 0;
      const drag = 0.25 + 0.75 * (1 - height);
      node.vx += ((goalX - node.dx) * 250 - node.vx * 8 - this.shake.x * drag) * dt;
      node.vy += ((goalY - node.dy) * 250 - node.vy * 8 - this.shake.y * drag) * dt;
      node.dx += node.vx * dt;
      node.dy += node.vy * dt;
    }
    if (this.lift > 0 || this.rise > 0) {
      this.rise -= 26 * dt;
      this.lift += this.rise * dt;
      if (this.lift <= 0) this.#land();
    }
  }

  #land() {
    const impact = Math.max(this.rise, -8);
    this.tall.speed += impact * 0.9;
    for (const node of this.nodes) node.vy += impact * 0.25 * (node.y + 1);
    this.lift = 0;
    this.rise = 0;
  }

  /** Dorong simpul di sekitar titik yang disentuh. */
  poke(x, y, power = 1) {
    for (const node of this.nodes) {
      const [dx, dy] = [node.x - x, node.y - y];
      const distance = Math.hypot(dx, dy) + 0.15;
      const push = (power * 1.6 * Math.exp(-distance * 1.4)) / distance;
      node.vx += dx * push * 3;
      node.vy += dy * push * 3;
    }
    this.tall.speed -= 4 * power;
  }

  /** Lompat; `power` 1 kira-kira setengah badan. */
  hop(power = 1) {
    if (this.lift > 0) return;
    this.rise = 5.2 * Math.sqrt(power);
    this.lift = 0.001;
    this.tall.speed += 5 * power;
  }

  calm() {
    this.lift = 0;
    this.rise = 0;
    for (const node of this.nodes) Object.assign(node, { dx: 0, dy: 0, vx: 0, vy: 0 });
  }

  get resting() {
    return (
      this.lift === 0 &&
      !this.pull &&
      this.tall.resting &&
      this.lean.resting &&
      this.size.resting &&
      this.nodes.every(
        ({ dx, dy, vx, vy }) =>
          Math.abs(vx) + Math.abs(vy) < 0.02 && Math.abs(dx) + Math.abs(dy) < 0.004,
      )
    );
  }

  /** Letak sebuah titik setelah badannya memendek, condong, dan membesar. */
  #place(x, y, dx, dy) {
    const tall = Math.max(0.35, this.tall.value);
    const wide = 1 + (1 - tall) * 0.75;
    const size = this.size.value;
    const up = (y + 1) * tall;
    return [(x * wide + this.lean.value * up + dx) * size, (up + dy) * size - 1];
  }

  /** Tabung dalam bentuk yang siap dilukis: xyz dan jari-jari kedua ujungnya. */
  tubes() {
    const size = this.size.value;
    const places = this.nodes.map(({ x, y, dx, dy }) => this.#place(x, y, dx, dy));
    return this.shape.tubes.flatMap(([a, b, start, end = start]) => [
      ...places[a],
      this.nodes[a].z * size,
      start * size,
      ...places[b],
      this.nodes[b].z * size,
      end * size,
    ]);
  }

  eyes() {
    const size = this.size.value;
    return this.shape.eyes.flatMap(([x, y, radius, z], index) => {
      const { i, j, share } = this.eyeNodes[index];
      const mix = (key) => this.nodes[i][key] * share + this.nodes[j][key] * (1 - share);
      return [...this.#place(x, y, mix("dx"), mix("dy")), z * size, radius * size];
    });
  }
}
