// Dokumen pertama yang dilihat pengunjung, sekaligus daftar hal yang bisa dicoba. Tugasnya
// mencentang diri sendiri begitu dilakukan. Di sini juga ada contoh isi untuk dokumen baru.

import { isNarrow } from "./dom.js";
import { toggleTask } from "./editing/commands.js";

const QUESTS = {
  tick: "Centang kotak ini di hasilnya",
  bold: "Ketik `**` di depan dan belakang satu kata, lihat siapa yang melompat",
  drop: "Seret satu jeli dari toples, jatuhkan ke sebuah paragraf",
  split: "Tarik jeli biru di garis tengah",
  edge: "Tarik jeli biru di tepi layar",
  move: "Pindahkan satu bagian dengan menyeret titik-titik di sampingnya",
};

const FENCE = "```";

/** Di HP pembaginya ada di tepi layar, bukan di tengah. */
const questsFor = (narrow) =>
  Object.entries(QUESTS)
    .filter(([name]) => name !== (narrow ? "split" : "edge"))
    .map(([, quest]) => `- [ ] ${quest}`)
    .join("\n");

export const welcome = () => `# Halo, aku Jeli

Editor Markdown yang tandanya hidup. Ketik \`#\` atau \`**\`, jeli yang punya tanda itu langsung bangun dan hasilnya jadi saat itu juga.

## Coba lima hal ini

${questsFor(isNarrow())}

> Semua tulisanmu tersimpan di browser ini saja, tidak dikirim ke mana pun.

## Kode ikut berwarna

${FENCE}js
const rasa = ["jambu", "mangga", "pandan"];
const hariIni = rasa[new Date().getDay() % rasa.length];
console.log(\`Hari ini rasa \${hariIni}\`);
${FENCE}

## Tabel tidak perlu dirapikan

| Jeli   | Yang diketik | Jadinya  |
| ------ | ------------ | -------- |
| Tebal  | \`**kata**\`   | **kata** |
| Miring | \`*kata*\`     | *kata*   |
| Coret  | \`~~kata~~\`   | ~~kata~~ |

Kalau tulisanmu sudah jadi, tekan **Unduh HTML**.
`;

/** Suntingan yang mencentang tugas perkenalan, atau null kalau sudah atau tidak ada. */
export function finishQuest(text, name) {
  const line = text.split("\n").indexOf(`- [ ] ${QUESTS[name]}`);
  return line < 0 ? null : toggleTask(text, line);
}

const today = () =>
  new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric" }).format();

export const STARTS = [
  { name: "Kosong", note: "Mulai dari nol", flavour: "link", text: () => "" },
  {
    name: "README",
    note: "Untuk halaman depan repo",
    flavour: "code",
    text: () => `# Nama proyek

Satu kalimat tentang gunanya dan untuk siapa.

## Cara menjalankan

1. Unduh repo ini
2. Pasang yang dibutuhkan, lalu jalankan

${FENCE}bash
npm install
npm start
${FENCE}

## Yang sudah dan belum

- [x] Halaman utama
- [ ] Tampilan di HP

## Lisensi

MIT
`,
  },
  {
    name: "Catatan kuliah",
    note: "Materi, tugas, pertanyaan",
    flavour: "task",
    text: () => `# Nama mata kuliah

${today()}

## Inti materi

- Hal pertama yang penting
- Hal kedua

> Kutipan dari dosen yang perlu diingat.

## Tugas

- [ ] Kerjakan sebelum pertemuan berikutnya

## Yang belum paham

1. Tulis pertanyaannya di sini
`,
  },
  { name: "Kenalan", note: "Contoh pertama", flavour: "heading", text: welcome },
];
