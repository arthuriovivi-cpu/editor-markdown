// Bentuk tiap jeli, ditulis seperti gambar titik-ke-titik.
//   nodes: "x y [z], …"            simpul; jeli berdiri di y = -1 dan kira-kira setinggi 2
//   tubes: "a b jari [jari], …"    tabung dari simpul a ke simpul b
//   eyes:  "x y jari z, …"         bola mata
//   blend: seberapa lumer sambungan antartabung

const rows = (text) => text.split(",").map((row) => row.trim().split(/\s+/).map(Number));

const turned = (degrees) => [Math.cos, Math.sin].map((part) => part((degrees * Math.PI) / 180));

/** Gelombang tilde dari kiri ke kanan. */
function wave(count, width, height, y) {
  return Array.from({ length: count }, (_, i) => {
    const t = i / (count - 1);
    return [(t - 0.5) * width, y + Math.sin(t * Math.PI * 2) * height];
  });
}

/** Bagian lingkaran, dari sudut `from` sampai `to` dalam derajat. */
function arc(x, y, radius, from, to, count) {
  return Array.from({ length: count }, (_, i) => {
    const [cos, sin] = turned(from + ((to - from) * i) / (count - 1));
    return [x + cos * radius, y + sin * radius];
  });
}

/** Bintang: simpul pertama di tengah, sisanya ujung lengan. `lean` membuatnya miring. */
function star(x, y, radius, arms, first, lean = 0) {
  const ends = Array.from({ length: arms }, (_, i) => {
    const [cos, sin] = turned(first + (360 * i) / arms);
    return [x + (cos + sin * lean) * radius, y + sin * radius];
  });
  return [[x, y], ...ends];
}

/** Mata rantai: cincin lonjong yang miring 38 derajat dan rebah sedikit ke depan. */
function ring(x, y, tilt) {
  const [cos, sin] = turned(38);
  return rows(".4 .3, .6 0, .4 -.3, -.4 -.3, -.6 0, -.4 .3").map(([a, b]) => [
    x + a * cos - b * sin,
    y + a * sin + b * cos,
    b * tilt,
  ]);
}

const chain = (first, count, r) =>
  Array.from({ length: count - 1 }, (_, i) => [first + i, first + i + 1, r]);

const loop = (first, count, r) => [...chain(first, count, r), [first + count - 1, first, r]];

const spokes = (centre, arms, inner, outer) =>
  Array.from({ length: arms }, (_, i) => [centre, centre + 1 + i, inner, outer]);

export const SHAPES = {
  heading: {
    nodes: rows("-.44 -.77, -.22 .77, .22 -.77, .44 .77, -.82 .34, .9 .34, -.9 -.34, .82 -.34"),
    tubes: rows("0 1 .23, 2 3 .23, 4 5 .23, 6 7 .23"),
    eyes: rows("-.25 .06 .26 .15, .29 .06 .26 .15"),
    blend: 0.1,
  },
  bold: {
    nodes: [...star(-0.66, -0.2, 0.6, 6, 30), ...star(0.66, -0.2, 0.6, 6, 30)],
    tubes: [...spokes(0, 6, 0.19, 0.22), ...spokes(7, 6, 0.19, 0.22)],
    eyes: rows("-.5 -.14 .28 .16, .5 -.14 .28 .16"),
    blend: 0.07,
  },
  italic: {
    nodes: star(0, -0.08, 0.76, 5, 90, 0.3),
    tubes: spokes(0, 5, 0.2, 0.22),
    eyes: rows("-.2 0 .24 .17, .28 0 .24 .17"),
    blend: 0.08,
  },
  strike: {
    nodes: wave(15, 2, 0.36, -0.37),
    tubes: chain(0, 15, 0.27),
    eyes: rows("-.73 .05 .24 .16, -.25 .04 .24 .16"),
    blend: 0.012,
  },
  code: {
    nodes: rows("-.86 -.1, -.56 -.8, -.18 .12, .12 -.8, .5 -.1, .8 -.8"),
    tubes: rows("0 1 .31 .17, 2 3 .33 .17, 4 5 .31 .17"),
    eyes: rows("-.8 -.1 .23 .18, -.12 .13 .25 .19, .56 -.1 .23 .18"),
    blend: 0.03,
  },
  quote: {
    nodes: rows("-.52 .72, .56 0, -.52 -.72"),
    tubes: rows("0 1 .27 .3, 1 2 .3 .27"),
    eyes: rows("-.04 .46 .25 .17, .42 .17 .25 .18"),
    blend: 0.05,
  },
  list: {
    nodes: rows("-.62 -.58, 0 -.58, .62 -.58"),
    tubes: rows("0 1 .41 .42, 1 2 .42 .41"),
    eyes: rows("-.27 -.44 .27 .27, .27 -.44 .27 .27"),
    blend: 0.004,
  },
  ordered: {
    nodes: rows("-.6 .38, -.12 .72, -.12 0, -.12 -.74, .6 -.73, .62 -.73"),
    tubes: rows("0 1 .21 .26, 1 2 .26, 2 3 .26, 4 5 .27"),
    eyes: rows("-.36 .64 .25 .15, .13 .64 .25 .15"),
    blend: 0.004,
  },
  task: {
    nodes: rows("-.68 .64, .68 .64, .68 -.78, -.68 -.78, -.27 -.12, -.03 -.37, .35 .12"),
    tubes: rows("0 1 .2, 1 2 .2, 2 3 .2, 3 0 .2, 4 5 .12, 5 6 .12"),
    eyes: rows("-.26 .72 .25 .13, .26 .72 .25 .13"),
    blend: 0.02,
  },
  link: {
    nodes: [...ring(-0.46, -0.36, 0.45), ...ring(0.46, 0.36, -0.45)],
    tubes: [...loop(0, 6, 0.15), ...loop(6, 6, 0.15)],
    eyes: rows(".3 .78 .24 .04, .78 .8 .24 .04"),
    blend: 0.03,
  },
  image: {
    nodes: rows("0 .56, 0 -.16, -.01 -.73, .01 -.73"),
    tubes: rows("0 1 .44 .22, 2 3 .27"),
    eyes: rows("-.25 .6 .27 .28, .25 .6 .27 .28"),
    blend: 0.02,
  },
  table: {
    nodes: rows("-.78 .68, 0 .68, .78 .68, .78 -.08, .78 -.84, 0 -.84, -.78 -.84, -.78 -.08"),
    tubes: rows("0 2 .16, 2 4 .16, 4 6 .16, 6 0 .16, 1 5 .16, 7 3 .16"),
    eyes: rows("-.39 .3 .28 .02, .39 .3 .28 .02"),
    blend: 0.03,
  },
  /** Garis pembagi `---`: berdiri tegak di antara dua kolom. */
  rule: {
    nodes: rows("0 .62, 0 0, 0 -.62"),
    tubes: rows("0 1 .36, 1 2 .36"),
    eyes: rows("-.2 .34 .24 .22, .2 .34 .24 .22"),
    blend: 0.004,
  },
  // Huruf-huruf tulisan "jeli". Titik di atas j dan i adalah matanya.
  letterJ: {
    nodes: [[0.12, 0.14], [0.12, -0.4], ...arc(-0.28, -0.86, 0.4, 0, -95, 8)],
    tubes: chain(0, 10, 0.27),
    eyes: rows(".12 .86 .42 0"),
    blend: 0.004,
  },
  letterE: {
    nodes: arc(0, -0.38, 0.56, 0, 315, 15),
    tubes: [...chain(0, 15, 0.24), [0, 8, 0.18]],
    eyes: [],
    blend: 0.002,
  },
  letterL: {
    nodes: rows("0 1, 0 .1, 0 -.73"),
    tubes: chain(0, 3, 0.27),
    eyes: [],
    blend: 0.004,
  },
  letterI: {
    nodes: rows("0 .14, 0 -.3, 0 -.73"),
    tubes: chain(0, 3, 0.27),
    eyes: rows("0 .86 .42 0"),
    blend: 0.004,
  },
};
