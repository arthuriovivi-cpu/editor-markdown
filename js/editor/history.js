// Riwayat untuk Urungkan dan Ulangi. Ketikan yang berdekatan digabung jadi satu langkah.

const PAUSE = 800; // milidetik diam yang memisahkan dua langkah
const MOST = 300;

export class History {
  constructor(clock = () => Date.now()) {
    this.clock = clock;
    this.reset({ text: "", start: 0, end: 0 });
  }

  reset(state) {
    this.now = state;
    this.past = [];
    this.future = [];
    this.typing = false;
    this.time = 0;
  }

  /** Kursor pindah tanpa mengubah teks: langkah berikutnya mulai dari sini. */
  move(start, end) {
    if (start === this.now.start && end === this.now.end) return;
    this.now = { ...this.now, start, end };
    this.typing = false;
  }

  /** `typing`: ketikan biasa, boleh digabung dengan yang sebelumnya. */
  record(state, typing = false) {
    if (state.text === this.now.text) {
      this.now = state;
      return;
    }
    const time = this.clock();
    const added = state.text.slice(this.now.end, state.end);
    const joins = typing && this.typing && time - this.time < PAUSE && !/\s/.test(added);
    if (!joins) this.past.push(this.now);
    if (this.past.length > MOST) this.past.shift();
    this.future = [];
    this.now = state;
    this.typing = typing;
    this.time = time;
  }

  undo() {
    if (!this.past.length) return null;
    this.future.push(this.now);
    this.now = this.past.pop();
    this.typing = false;
    return this.now;
  }

  redo() {
    if (!this.future.length) return null;
    this.past.push(this.now);
    this.now = this.future.pop();
    this.typing = false;
    return this.now;
  }
}
