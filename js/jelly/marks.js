// Dua belas jeli di toples: namanya, dan apa yang diketik kalau tidak memakai jeli.

const apple = /Mac|iPhone|iPad/.test(navigator.platform);

/** Pintasan sesuai papan ketiknya: Ctrl B di Windows, ⌘ B di Mac. */
const keys = (...names) =>
  names
    .map((name) => (apple ? ({ Ctrl: "⌘", Alt: "⌥", Shift: "⇧" }[name] ?? name) : name))
    .map((name) => `<kbd>${name}</kbd>`)
    .join(" ");

export const MARKS = [
  {
    kind: "heading",
    label: "Judul",
    hint: "Ketik <code>#</code> lalu spasi di awal baris. Makin banyak pagarnya, makin kecil judulnya.",
    keys: keys("Ctrl", "Alt", "1"),
  },
  {
    kind: "bold",
    label: "Tebal",
    hint: "Apit katanya: <code>**kata**</code>",
    keys: keys("Ctrl", "B"),
  },
  {
    kind: "italic",
    label: "Miring",
    hint: "Apit katanya: <code>*kata*</code>",
    keys: keys("Ctrl", "I"),
  },
  {
    kind: "strike",
    label: "Coret",
    hint: "Apit katanya: <code>~~kata~~</code>",
    keys: keys("Ctrl", "Shift", "X"),
  },
  {
    kind: "code",
    label: "Kode",
    hint: "Satu <code>`</code> untuk potongan pendek, tiga <code>```</code> di baris sendiri untuk blok.",
    keys: keys("Ctrl", "E"),
  },
  {
    kind: "quote",
    label: "Kutipan",
    hint: "Ketik <code>&gt;</code> lalu spasi di awal baris.",
    keys: keys("Ctrl", "Shift", "."),
  },
  {
    kind: "list",
    label: "Daftar",
    hint: "Ketik <code>-</code> lalu spasi di awal baris.",
    keys: keys("Ctrl", "Shift", "8"),
  },
  {
    kind: "ordered",
    label: "Nomor",
    hint: "Ketik <code>1.</code> lalu spasi di awal baris. Nomor berikutnya muncul sendiri.",
    keys: keys("Ctrl", "Shift", "7"),
  },
  {
    kind: "task",
    label: "Tugas",
    hint: "Ketik <code>- [ ]</code> lalu spasi. Kotaknya bisa dicentang di hasilnya.",
    keys: keys("Ctrl", "Shift", "9"),
  },
  {
    kind: "link",
    label: "Tautan",
    hint: "<code>[teks](alamat)</code>. Atau pilih teksnya, lalu tempel alamatnya.",
    keys: keys("Ctrl", "K"),
  },
  { kind: "image", label: "Gambar", hint: "<code>![keterangan](alamat gambar)</code>" },
  { kind: "table", label: "Tabel", hint: "Pilih ukurannya, lalu isi. <kbd>Tab</kbd> pindah sel." },
];
