// Rasa tiap jeli, dalam OKLCH: warna utama, pekat (atas), menyala (bawah), tinta untuk tulisan,
// dan latar halaman saat tandanya dipakai. Yang pekat bergeser ke arah biru dan yang menyala ke
// arah kuning, seperti permen kena cahaya.

export const FLAVOURS = {
  heading: {
    colour: [0.66, 0.25, 8],
    deep: [0.55, 0.24, 355],
    glow: [0.8, 0.15, 25],
    ink: [0.55, 0.23, 5],
    ground: [0.88, 0.09, 5],
  },
  bold: {
    colour: [0.76, 0.18, 55],
    deep: [0.66, 0.21, 38],
    glow: [0.88, 0.14, 80],
    ink: [0.56, 0.17, 45],
    ground: [0.9, 0.1, 65],
  },
  italic: {
    colour: [0.89, 0.18, 98],
    deep: [0.78, 0.17, 72],
    glow: [0.96, 0.12, 105],
    ink: [0.55, 0.12, 80],
    ground: [0.93, 0.13, 95],
  },
  strike: {
    colour: [0.84, 0.22, 128],
    deep: [0.7, 0.2, 142],
    glow: [0.94, 0.16, 118],
    ink: [0.54, 0.15, 135],
    ground: [0.93, 0.13, 122],
  },
  code: {
    colour: [0.61, 0.25, 298],
    deep: [0.48, 0.25, 284],
    glow: [0.77, 0.17, 310],
    ink: [0.5, 0.25, 292],
    ground: [0.85, 0.09, 300],
  },
  quote: {
    colour: [0.8, 0.15, 350],
    deep: [0.68, 0.19, 335],
    glow: [0.91, 0.08, 10],
    ink: [0.55, 0.2, 345],
    ground: [0.9, 0.075, 345],
  },
  list: {
    colour: [0.83, 0.14, 175],
    deep: [0.7, 0.13, 195],
    glow: [0.93, 0.1, 160],
    ink: [0.53, 0.1, 185],
    ground: [0.91, 0.1, 172],
  },
  ordered: {
    colour: [0.63, 0.21, 258],
    deep: [0.5, 0.23, 266],
    glow: [0.79, 0.13, 235],
    ink: [0.5, 0.22, 262],
    ground: [0.84, 0.09, 256],
  },
  task: {
    colour: [0.77, 0.2, 148],
    deep: [0.64, 0.17, 158],
    glow: [0.9, 0.17, 132],
    ink: [0.53, 0.15, 152],
    ground: [0.91, 0.12, 148],
  },
  link: {
    colour: [0.73, 0.15, 230],
    deep: [0.57, 0.17, 250],
    glow: [0.9, 0.09, 208],
    ink: [0.53, 0.13, 238],
    ground: [0.91, 0.075, 212],
  },
  image: {
    colour: [0.66, 0.24, 30],
    deep: [0.55, 0.23, 18],
    glow: [0.8, 0.16, 55],
    ink: [0.55, 0.21, 25],
    ground: [0.87, 0.09, 32],
  },
  table: {
    colour: [0.62, 0.25, 330],
    deep: [0.5, 0.23, 312],
    glow: [0.78, 0.17, 345],
    ink: [0.52, 0.23, 325],
    ground: [0.87, 0.09, 325],
  },
  rule: {
    colour: [0.72, 0.16, 232],
    deep: [0.58, 0.19, 252],
    glow: [0.87, 0.1, 210],
    ink: [0.52, 0.14, 240],
    ground: [0.88, 0.09, 232],
  },
};

export const css = ([l, c, h]) => `oklch(${l} ${c} ${h})`;

/** OKLCH ke RGB linear 0 sampai 1, satuan yang dipakai saat melukis cahaya. */
export function toLinear([lightness, chroma, hue]) {
  const angle = (hue * Math.PI) / 180;
  const [a, b] = [chroma * Math.cos(angle), chroma * Math.sin(angle)];
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((part) => Math.min(1, Math.max(0, part)));
}

/** Kode warna untuk tempat yang belum mengerti oklch(), seperti warna bilah peramban di HP. */
export const toHex = (colour) =>
  "#" +
  toLinear(colour)
    .map((part) => (part <= 0.0031308 ? part * 12.92 : 1.055 * part ** (1 / 2.4) - 0.055))
    .map((part) => Math.round(part * 255))
    .map((part) => part.toString(16).padStart(2, "0"))
    .join("");
