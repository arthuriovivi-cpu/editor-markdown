// Menyamakan isi sebuah elemen dengan isi baru tanpa membangun ulang semuanya, supaya centang,
// gambar, dan gulungan tidak berkedip. Elemen yang benar-benar baru dikembalikan untuk dianimasikan.

const alike = (one, two) =>
  one.nodeType === two.nodeType &&
  one.nodeName === two.nodeName &&
  (one.nodeType === Node.TEXT_NODE ? one.data === two.data : one.outerHTML === two.outerHTML);

const related = (one, two) => one.nodeName === two.nodeName;

function sameAttributes(old, next) {
  for (const { name } of [...old.attributes]) {
    if (!next.hasAttribute(name) && name !== "class") old.removeAttribute(name);
  }
  for (const { name, value } of next.attributes) {
    if (old.getAttribute(name) !== value) old.setAttribute(name, value);
  }
  if (old.nodeName === "INPUT") old.checked = next.hasAttribute("checked");
}

function same(old, next, fresh) {
  if (old.nodeType === Node.TEXT_NODE) {
    if (old.data !== next.data) old.data = next.data;
    return;
  }
  sameAttributes(old, next);
  children(old, next, fresh);
}

function children(old, next, fresh) {
  const [olds, nexts] = [[...old.childNodes], [...next.childNodes]];
  let top = 0;
  while (top < olds.length && top < nexts.length && alike(olds[top], nexts[top])) top++;
  let [oldEnd, nextEnd] = [olds.length, nexts.length];
  while (oldEnd > top && nextEnd > top && alike(olds[oldEnd - 1], nexts[nextEnd - 1])) {
    oldEnd--;
    nextEnd--;
  }
  const after = olds[oldEnd] ?? null;
  let from = top;
  for (const node of nexts.slice(top, nextEnd)) {
    const match = olds.slice(from, oldEnd).findIndex((candidate) => related(candidate, node));
    if (match < 0) {
      old.insertBefore(node, olds[from] && from < oldEnd ? olds[from] : after);
      if (node.nodeType === Node.ELEMENT_NODE) fresh.push(node);
      continue;
    }
    for (const gone of olds.slice(from, from + match)) gone.remove();
    from += match + 1;
    same(olds[from - 1], node, fresh);
  }
  for (const gone of olds.slice(from, oldEnd)) gone.remove();
}

/** Hasilnya daftar elemen baru di dalam `element`. */
export function morph(element, html) {
  const next = document.createElement("template");
  next.innerHTML = html;
  const fresh = [];
  children(element, next.content, fresh);
  return fresh;
}
