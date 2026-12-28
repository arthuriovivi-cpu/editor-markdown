// Merakit dokumen jadi satu berkas HTML yang bisa dibuka tanpa internet: gaya dan hurufnya ikut.

import { escapeHtml } from "./markdown/entities.js";
import { FLAVOURS, css } from "./jelly/flavours.js";

const FONTS = [
  { file: "google-sans-flex", family: "Google Sans Flex", weight: "300 900", needed: () => true },
  {
    file: "google-sans-flex-italic",
    family: "Google Sans Flex",
    weight: "300 900",
    style: "italic",
    needed: (body) => /<em>/.test(body),
  },
  {
    file: "google-sans-code",
    family: "Google Sans Code",
    weight: "400 700",
    needed: (body) => /<code>/.test(body),
  },
];

const DARK =
  "--page:#17102f;--text:#f3f0ff;--muted:#aaa1cf;--hair:#352a5e;" +
  "--code-page:#0d0820;--code-tint:#2a2050;";

/** Warna dokumen untuk sebuah rasa, dalam nilai jadi supaya dimengerti browser lama. */
export function accent(flavour, dark = false) {
  const { colour, ink, ground } = FLAVOURS[flavour] ?? FLAVOURS.heading;
  const [lightness, , hue] = colour;
  const colours = {
    accent: css(colour),
    "accent-ink": css(dark ? [0.82, 0.13, hue] : ink),
    "accent-tint": dark ? "#271d4d" : css([0.955, 0.035, hue]),
    // Centang putih tidak terbaca di atas rasa yang terang seperti mangga atau mint.
    "on-accent": lightness > 0.7 ? "#1d1147" : "#fff",
    around: css(dark ? [0.3, 0.09, hue] : ground),
  };
  return Object.entries(colours)
    .map(([name, value]) => `--${name}:${value};`)
    .join("");
}

function themeRules(flavour, theme) {
  const light = `.document{${accent(flavour)}}`;
  const dark = `.document{color-scheme:dark;${DARK}${accent(flavour, true)}}`;
  if (theme === "gelap") return dark;
  if (theme === "terang") return light;
  return `${light}@media (prefers-color-scheme:dark){${dark}}`;
}

/** Daftar isi, ditaruh setelah judul utamanya. */
function withContents(body, headings) {
  const shown = headings.filter(({ level }) => level === 2 || level === 3);
  if (shown.length < 2) return body;
  const rows = shown.map(
    ({ level, id, text }) =>
      `<li class="level-${level}"><a href="#${escapeHtml(id)}">${escapeHtml(text)}</a></li>`,
  );
  const list = `<nav class="contents"><p>Daftar isi</p><ul>${rows.join("")}</ul></nav>`;
  const end = body.startsWith("<h1") ? body.indexOf("</h1>") + 5 : 0;
  return body.slice(0, end) + list + body.slice(end);
}

// Halaman jadinya: selembar kertas di atas latar sewarna rasanya.
const PAGE = `
html{-webkit-text-size-adjust:100%}
body{margin:0;min-height:100vh;padding:clamp(10px,5vw,64px) 0;background:var(--around)!important}
main{width:min(49rem,100% - 20px);margin:0 auto;padding:clamp(1.5rem,6.5vw,4.25rem);
border-radius:30px;background:var(--page)}
main>:first-child{margin-top:0}
main>:last-child{margin-bottom:0}
.contents{margin:0 0 2em;padding:1em 1.3em;border-radius:1.15em;background:var(--accent-tint)}
.contents p{margin:0 0 .3em;font-weight:760}
.contents ul{margin:0}
.contents .level-3{margin-left:1.4em}
@media print{body{padding:0;background:none!important}main{width:auto;margin:0;padding:0}.document .code pre{white-space:pre-wrap}}
`;

/**
 * @param page `{ title, body, headings, flavour, theme, toc }`; theme: terang, gelap, atau ikut
 * @param assets `{ style, fonts }`: isi css/document.css dan huruf sebagai `{ [berkas]: base64 }`
 */
export function buildPage({ title, body, headings, flavour, theme, toc }, { style, fonts = {} }) {
  const faces = FONTS.filter(({ file }) => fonts[file]).map(
    ({ file, family, weight, style: slant = "normal" }) =>
      `@font-face{font-family:"${family}";font-weight:${weight};font-style:${slant};` +
      `src:url(data:font/woff2;base64,${fonts[file]}) format("woff2")}`,
  );
  return `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>
${faces.join("\n")}
${style.trim()}
${PAGE.trim()}
${themeRules(flavour, theme)}
</style>
</head>
<body class="document">
<main>
${toc ? withContents(body, headings) : body}
</main>
</body>
</html>
`;
}

/** Huruf mana saja yang benar-benar dipakai isi dokumen ini. */
export const fontsFor = (body) =>
  FONTS.filter(({ needed }) => needed(body)).map(({ file }) => file);
