// Pengganti painter.js untuk perangkat tanpa WebGL: jeli yang sama, digambar datar di kanvas biasa.

const rgb = (linear, alpha = 1) => {
  const parts = linear.map((part) => Math.round(255 * Math.max(0, Math.min(1, part)) ** (1 / 2.2)));
  return `rgb(${parts.join(" ")} / ${alpha})`;
};

/** Tabung dengan ujung bulat yang jari-jarinya boleh berbeda. */
function trace(pen, [ax, ay, ra, bx, by, rb]) {
  const angle = Math.atan2(by - ay, bx - ax);
  const far = Math.hypot(bx - ax, by - ay);
  const open = far > Math.abs(ra - rb) ? Math.acos((ra - rb) / far) : ra > rb ? 0 : Math.PI;
  pen.beginPath();
  pen.arc(ax, ay, ra, angle + open, angle - open + Math.PI * 2);
  pen.arc(bx, by, rb, angle - open, angle + open);
  pen.closePath();
}

/** Kilau di ujung atas tabung, paling banyak empat dan tidak berdempetan. */
function shines(parts) {
  const spots = [];
  for (const [ax, ay, ra, bx, by, rb] of parts) {
    const spot = ay < by ? [ax, ay, ra] : [bx, by, rb];
    const crowded = spots.some(([x, y]) => Math.hypot(spot[0] - x, spot[1] - y) < spot[2] * 3);
    if (!crowded && spots.length < 4) spots.push(spot);
  }
  return spots;
}

export function makeFlatPainter() {
  const canvas = document.createElement("canvas");
  const pen = canvas.getContext("2d");
  return {
    canvas,
    lost: false,
    paint({ tubes, eyes, gaze, lids, turn, colour, deep, glow }, width, height, scale) {
      if (canvas.width < width) canvas.width = width;
      if (canvas.height < height) canvas.height = height;
      pen.clearRect(0, 0, canvas.width, canvas.height);
      const place = (x, y, z) => [
        width / 2 + (turn[0] * x + turn[1] * y + turn[2] * z) * scale,
        height / 2 - (turn[3] * x + turn[4] * y + turn[5] * z) * scale,
      ];
      const parts = [];
      for (let i = 0; i < tubes.length; i += 8) {
        const [ax, ay, az, ra, bx, by, bz, rb] = tubes.slice(i, i + 8);
        parts.push([...place(ax, ay, az), ra * scale, ...place(bx, by, bz), rb * scale]);
      }
      const shade = pen.createLinearGradient(0, height / 2 - scale, 0, height / 2 + scale);
      shade.addColorStop(0, rgb(deep));
      shade.addColorStop(0.45, rgb(colour));
      shade.addColorStop(1, rgb(glow));
      pen.fillStyle = shade;
      for (const part of parts) {
        trace(pen, part);
        pen.fill();
      }
      pen.fillStyle = "rgb(255 255 255 / .55)";
      for (const [x, y, r] of shines(parts)) {
        pen.beginPath();
        pen.ellipse(x - r * 0.3, y - r * 0.4, r * 0.26, r * 0.14, -0.6, 0, Math.PI * 2);
        pen.fill();
      }
      const look = [0, 3].map(
        (row) => turn[row] * gaze[0] + turn[row + 1] * gaze[1] + turn[row + 2] * gaze[2],
      );
      for (let i = 0; i < eyes.length; i += 4) {
        const [x, y] = place(eyes[i], eyes[i + 1], eyes[i + 2]);
        drawEye(pen, x, y, eyes[i + 3] * scale, look, lids, rgb(colour), rgb(deep));
      }
    },
  };
}

function drawEye(pen, x, y, r, [gx, gy], lids, colour, deep) {
  const disc = (dx, dy, radius, fill) => {
    pen.fillStyle = fill;
    pen.beginPath();
    pen.arc(x + dx, y + dy, radius, 0, Math.PI * 2);
    pen.fill();
  };
  disc(0, 0, r * 1.07, deep);
  disc(0, 0, r, "#fff");
  pen.save();
  pen.clip();
  const [px, py] = [gx * r * 0.55, -gy * r * 0.55];
  disc(px, py, r * 0.66, "#1d1147");
  disc(px - r * 0.22, py - r * 0.24, r * 0.22, "#fff");
  disc(px + r * 0.22, py + r * 0.2, r * 0.1, "#fff");
  pen.fillStyle = colour;
  pen.fillRect(x - r, y - r, r * 2, r * 2 * Math.min(1, lids * 0.75));
  pen.restore();
}
