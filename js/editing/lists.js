// Penomoran ulang daftar bernomor.
import { isBlank, parseLine, quoteDepth } from "./source.js";

const NUMBER = /^(\d+)([.)])/;

// Awal daftar yang memuat baris ini (boleh berisi baris kosong dan lanjutan berlekuk).
export function listStart(values, index) {
  let start = index;
  for (let i = index - 1; i >= 0; i -= 1) {
    const parts = parseLine(values[i]);
    if (parts.marker) start = i;
    else if (!parts.indent && !isBlank(values[i])) break;
  }
  return start;
}

/**
 * Menomori ulang daftar mulai dari butir `index` sampai daftar habis.
 * `restart`: butir pertama di tingkat barunya mulai lagi dari 1.
 */
export function renumber(values, index, { restart = false } = {}) {
  const result = [...values];
  const counts = new Map();
  const depth = quoteDepth(parseLine(values[index]).quote);
  for (let i = listStart(values, index); i < values.length; i += 1) {
    const parts = parseLine(values[i]);
    if (quoteDepth(parts.quote) !== depth) break;
    if (!parts.marker) {
      if (!parts.indent && !isBlank(values[i])) break;
      continue;
    }
    const level = parts.indent.length;
    for (const key of [...counts.keys()]) if (key > level) counts.delete(key);
    const found = NUMBER.exec(parts.marker);
    if (!found) {
      counts.delete(level);
      continue;
    }
    let number = Number(found[1]);
    if (i >= index && counts.has(level)) number = counts.get(level) + 1;
    else if (i === index && restart) number = 1;
    counts.set(level, number);
    const marker = parts.marker.replace(NUMBER, `${number}${found[2]}`);
    result[i] =
      parts.quote +
      parts.indent +
      marker +
      values[i].slice(parts.quote.length + parts.indent.length + parts.marker.length);
  }
  return result;
}
