// Alat bantu baris: potongan baris di dalam wadah, dan penebak jenis baris.

/** Potongan baris: `text` adalah sisa baris setelah awalan wadah, `pad` spasi semu dari tab. */
export function makeView(line, source) {
  return { line, col: 0, pad: 0, text: source, lazy: false };
}

export function column(view, index) {
  return view.col + Math.max(0, index - view.pad);
}

export function advance(view, count) {
  return {
    line: view.line,
    col: column(view, count),
    pad: Math.max(0, view.pad - count),
    text: view.text.slice(count),
    lazy: view.lazy,
  };
}

/** Buang `width` kolom indentasi; tab yang kelebihan menjadi spasi semu. */
export function stripIndent(view, width) {
  let index = 0;
  let columns = 0;
  while (columns < width && (view.text[index] === " " || view.text[index] === "\t")) {
    columns += view.text[index] === "\t" ? 4 - (columns % 4) : 1;
    index += 1;
  }
  const rest = advance(view, index);
  const extra = Math.max(0, columns - width);
  return { ...rest, pad: rest.pad + extra, text: " ".repeat(extra) + rest.text };
}

export function indentOf(text) {
  let columns = 0;
  for (const char of text) {
    if (char === " ") columns += 1;
    else if (char === "\t") columns += 4 - (columns % 4);
    else break;
  }
  return columns;
}

export function isBlank(text) {
  return !/[^ \t]/.test(text);
}

/** Posisi huruf pertama yang bukan spasi, atau -1 kalau indentasinya sudah jadi blok kode. */
export function blockStart(text) {
  let index = 0;
  while (index < 4 && text[index] === " ") index += 1;
  return index < 4 && text[index] !== "\t" ? index : -1;
}

export function isRule(text) {
  const start = blockStart(text);
  const char = text[start];
  if (start < 0 || (char !== "-" && char !== "*" && char !== "_")) return false;
  let count = 0;
  for (let index = start; index < text.length; index += 1) {
    if (text[index] === char) count += 1;
    else if (text[index] !== " " && text[index] !== "\t") return false;
  }
  return count >= 3;
}

export function atxHeading(text) {
  const match = /^ {0,3}(#{1,6})(?=[ \t]|$)/.exec(text);
  return match ? { level: match[1].length, end: match[0].length } : null;
}

export function fenceOpen(text) {
  const match = /^( {0,3})(`{3,}|~{3,})/.exec(text);
  if (!match) return null;
  const [whole, indent, ticks] = match;
  if (ticks[0] === "`" && text.indexOf("`", whole.length) >= 0) return null;
  return { indent: indent.length, ticks, end: whole.length };
}

export function fenceCloses(text, fence) {
  const match = /^ {0,3}(`{3,}|~{3,})[ \t]*$/.exec(text);
  return !!match && match[1][0] === fence.ticks[0] && match[1].length >= fence.ticks.length;
}

/** Penanda daftar: `skip` huruf yang dibuang di baris pertama, `width` indentasi lanjutannya. */
export function listMarker(text) {
  const match = /^( {0,3})([-+*]|(\d{1,9})([.)]))(?=[ \t]|$)/.exec(text);
  if (!match || isRule(text)) return null;
  const [whole, indent, marker, number, delimiter] = match;
  let spaces = 0;
  while (
    spaces < 5 &&
    (text[whole.length + spaces] === " " || text[whole.length + spaces] === "\t")
  ) {
    spaces += 1;
  }
  const empty = isBlank(text.slice(whole.length));
  const gap = empty || spaces > 4 ? 1 : spaces;
  return {
    from: indent.length,
    end: whole.length,
    skip: Math.min(text.length, whole.length + gap),
    width: indentOf(text) + marker.length + gap,
    ordered: number !== undefined,
    number: number === undefined ? 1 : Number(number),
    kind: delimiter ?? marker,
    empty,
  };
}

export function quoteMarker(text) {
  const match = /^ {0,3}>/.exec(text);
  if (!match) return null;
  const next = text[match[0].length];
  return { from: match[0].length - 1, skip: match[0].length + (next === " " || next === "\t") };
}

export function opensComment(text) {
  return /^ {0,3}<!--/.test(text);
}

/** Apakah baris ini memutus paragraf. `lazy` berarti paragrafnya ada di wadah yang lebih dalam. */
export function interrupts(text, lazy) {
  if (blockStart(text) < 0) return false;
  if (atxHeading(text) || fenceOpen(text) || isRule(text) || quoteMarker(text)) return true;
  const item = listMarker(text);
  if (item) return lazy || (!item.empty && item.number === 1);
  return opensComment(text);
}

/** Ikuti apakah paragraf masih terbuka, untuk aturan "lazy continuation". */
export function trackParagraph(state, text) {
  let rest = text;
  for (let depth = 0; depth < 32; depth += 1) {
    const marker = quoteMarker(rest) ?? listMarker(rest);
    if (!marker) break;
    rest = rest.slice(marker.skip);
  }
  if (state.fence) {
    if (fenceCloses(rest, state.fence)) state.fence = null;
    state.open = false;
    return;
  }
  state.fence = fenceOpen(rest);
  const underline = state.open && /^ {0,3}(=+|-+)[ \t]*$/.test(rest);
  const starts = state.fence || atxHeading(rest) || isRule(rest) || underline;
  const code = !state.open && indentOf(rest) >= 4;
  state.open = !isBlank(rest) && !starts && !code;
}
