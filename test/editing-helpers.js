// Alat bantu tes: "|" adalah kursor, "[" dan "]" (ditulis ⟦ ⟧) mengapit pilihan.

/** "ha|lo" atau "⟦halo⟧" menjadi { text, start, end }. */
export function at(marked) {
  if (marked.includes("|") && !marked.includes("⟦")) {
    const caret = marked.indexOf("|");
    const bars = marked.slice(0, caret) + marked.slice(caret + 1);
    return { text: bars, start: caret, end: caret };
  }
  const start = marked.indexOf("⟦");
  const end = marked.indexOf("⟧") - 1;
  return { text: marked.replace("⟦", "").replace("⟧", ""), start, end };
}

/** Tabel memakai "|", jadi kursornya "‸". */
export function cell(marked) {
  const start = marked.indexOf("‸");
  return { text: marked.replace("‸", ""), start, end: start };
}

export function apply(text, edit) {
  return text.slice(0, edit.from) + edit.insert + text.slice(edit.to);
}

/** Hasil edit ditulis kembali dengan penanda kursor/pilihan. */
export function show(state, edit, caret = "|") {
  if (!edit) return null;
  const text = apply(state.text, edit);
  if (edit.start === edit.end) return text.slice(0, edit.start) + caret + text.slice(edit.start);
  const selected = text.slice(edit.start, edit.end);
  return `${text.slice(0, edit.start)}⟦${selected}⟧${text.slice(edit.end)}`;
}
