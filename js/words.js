// Hitung kata, waktu baca, waktu relatif, dan nama berkas dalam bahasa Indonesia.

const WORDS_PER_MINUTE = 200;
const WORD = /[\p{L}\p{N}][\p{L}\p{M}\p{N}]*(?:['’._-][\p{L}\p{M}\p{N}]+)*/gu;
const DAY = 86_400_000;

export function countWords(text) {
  const prose = String(text)
    .replace(/^[ \t>]*(?:`{3,}|~{3,}).*$/gm, " ")
    .replace(/\]\([^()\s]*(?:[ \t]+"[^"\n]*")?\)/g, "] ")
    .replace(/\b(?:https?:\/\/|mailto:|www\.)[^\s<>()]+/gi, " ")
    .replace(/<\/?[a-z][^<>]*>/gi, " ")
    // Nomor daftar dan kotak tugas adalah penanda, bukan kata.
    .replace(/^[ \t>]*(?:(?:[-*+]|\d{1,9}[.)])[ \t]+)?(?:\[[ xX]\][ \t])?/gm, " ")
    .replaceAll("_", " ");
  return prose.match(WORD)?.length ?? 0;
}

export const readingTime = (words) =>
  `${Math.max(1, Math.round(words / WORDS_PER_MINUTE))} menit baca`;

const startOfDay = (time) => new Date(time).setHours(0, 0, 0, 0);

export function ago(time, now = Date.now()) {
  const minutes = Math.floor((now - time) / 60_000);
  if (minutes < 1) return "baru saja";
  if (minutes < 60) return `${minutes} menit lalu`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} jam lalu`;
  const days = Math.round((startOfDay(now) - startOfDay(time)) / DAY);
  if (days <= 1) return "kemarin";
  if (days < 7) return `${days} hari lalu`;
  const format = { day: "numeric", month: "short", year: "numeric" };
  return new Date(time).toLocaleDateString("id-ID", format);
}

export function fileName(title, extension) {
  const words =
    String(title)
      .normalize("NFC")
      .match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  let name = Array.from(words.join("-")).slice(0, 60).join("").replace(/-+$/, "") || "catatan";
  // Nama ini dilarang di Windows.
  if (/^(?:con|prn|aux|nul|com\d|lpt\d)$/i.test(name)) name = `catatan-${name}`;
  return `${name}.${String(extension).replace(/^\.+/, "")}`;
}
