// Memasangkan pembuka dan penutup `*`, `_`, dan `~` menurut aturan CommonMark.

const TAGS = { "~": ["del", "strike"], 1: ["em", "italic"], 2: ["strong", "bold"] };

function compatible(opener, closer) {
  if (opener.ch !== closer.ch) return false;
  if (closer.ch === "~") return opener.length === closer.length;
  const both = opener.canClose || closer.canOpen;
  if (!both || (opener.length + closer.length) % 3 !== 0) return true;
  return opener.length % 3 === 0 && closer.length % 3 === 0;
}

function match(opener, closer, spans) {
  const paired = opener.right - opener.left >= 2 && closer.right - closer.left >= 2;
  let use = paired ? 2 : 1;
  if (closer.ch === "~") use = closer.length;
  const [tag, name] = TAGS[closer.ch === "~" ? "~" : use];
  const open = [opener.right - use, opener.right];
  const close = [closer.left, closer.left + use];
  opener.opens.unshift(tag);
  closer.closes.push(tag);
  opener.right -= use;
  closer.left += use;
  spans.push({
    name,
    from: open[0],
    to: close[1],
    marks: [open, close],
    content: [open[1], close[0]],
  });
}

/** Pasangkan semua pembatas dalam `delimiters`; hasilnya dicatat di token dan di `spans`. */
export function pairDelimiters(delimiters, spans) {
  const openers = [];
  // Batas bawah pencarian per jenis penutup, supaya masukan jahat tetap linear.
  const floors = new Map();
  for (const closer of delimiters) {
    const key = `${closer.ch}${closer.canOpen}${closer.length % 3}`;
    while (closer.canClose && closer.left < closer.right) {
      const floor = floors.get(key) ?? 0;
      let found = openers.length - 1;
      while (found >= floor && !compatible(openers[found], closer)) found -= 1;
      if (found < floor) {
        floors.set(key, openers.length);
        break;
      }
      const opener = openers[found];
      match(opener, closer, spans);
      openers.length = opener.left < opener.right ? found + 1 : found;
      for (const [name, value] of floors) floors.set(name, Math.min(value, openers.length));
    }
    if (closer.canOpen && closer.left < closer.right) openers.push(closer);
  }
}
