# Jeli

Editor Markdown yang tandanya hidup. `#`, `**`, `>`, dan sembilan tanda lain jadi jeli 3D yang duduk di toples. Mata mereka mengikuti ketikanmu, jeli yang tandanya sedang kamu pakai ikut bangun, dan badannya bisa ditarik sampai lepas lalu dijatuhkan ke tulisan.

**[Coba di browser](https://arthuriovivi-cpu.github.io/editor-markdown/)**

![Mengetik judul dan daftar tugas, lalu menjatuhkan jeli kutipan ke sebuah paragraf](docs/jeli.webp)

Dibuat dengan HTML, CSS, dan JavaScript murni, tanpa framework dan tanpa dependensi. Pengurai Markdown, pewarna kode, dan jeli 3D-nya ditulis dari nol.

## Yang bisa dicoba

- **Ketik tandanya.** Hasilnya langsung jadi di kolom kanan, dan warna halaman ikut tanda yang sedang dipakai.
- **Ketuk jelinya** untuk memberi tanda pada kata atau baris tempat kursor berada. Ketuk Judul beberapa kali untuk mengganti ukurannya.
- **Tarik jeli sampai lepas**, lalu jatuhkan ke sebuah baris di kiri atau ke bagian mana pun di hasilnya.
- **Centang tugas** langsung di hasil. Kalau semuanya beres, ada kejutan kecil.
- **Pindahkan satu bagian** dengan menyeret titik-titik di sampingnya. Teks Markdown-nya ikut pindah.
- **Tarik jeli biru di tengah** untuk mengatur lebar kolom. Di HP, jeli itu menarik hasilnya masuk dari kanan.
- **Unduh jadi HTML**: pilih warna, latar terang atau gelap, dan daftar isi. Hasilnya satu berkas yang bisa dibuka tanpa internet, lengkap dengan hurufnya.
- **Salin tautan** untuk membagikan tulisan tanpa server. Isinya dipadatkan ke dalam alamatnya.
- **Simpan banyak dokumen** di browser. Berkas `.md` bisa dibuka dari daftar dokumen, atau dijatuhkan saja ke halaman.

<img src="docs/hp.webp" alt="Tampilan di HP: menulis, melihat hasil, dan memilih warna sebelum mengunduh" width="812">

## Cara kerja jelinya

Tiap jeli adalah beberapa titik yang dihubungkan tabung, misalnya `#` punya delapan titik dan empat tabung. Titik-titik itu terikat pegas ke tempat asalnya dan ke tetangganya, jadi badannya gepeng saat mendarat dan melar saat ditarik ([`body.js`](js/jelly/body.js)).

Gambarnya dibuat di kartu grafis dengan _raymarching_: tiap piksel menembakkan satu sinar, mencari permukaan jelinya, lalu menghitung bias cahaya di dalamnya ([`painter.js`](js/jelly/painter.js)). Semua jeli memakai satu shader yang sama. Yang berbeda hanya data bentuk ([`shapes.js`](js/jelly/shapes.js)) dan warnanya ([`flavours.js`](js/jelly/flavours.js)).

Supaya tetap ringan:

- Layar hanya digambar ulang selama ada yang bergerak. Setelah 40 detik diam, semua jeli tertidur.
- Tiap jeli hanya dilukis di kotak yang ditempatinya, dan tiap piksel hanya menghitung tabung yang ada di dekatnya.
- Kalau perangkatnya kewalahan, ketajamannya diturunkan. Kalau masih berat, atau WebGL 2 tidak ada, jelinya digambar datar di kanvas biasa ([`flat.js`](js/jelly/flat.js)).
- Kalau perangkat meminta gerakan dikurangi, jelinya diam di tempat.

Tambahkan `?jeli=datar` di alamatnya untuk melihat versi datarnya.

## Markdown yang dimengerti

Mengikuti cara GitHub membacanya: judul, paragraf, tebal, miring, coret, kode, blok kode, kutipan bertingkat, daftar bertingkat, daftar tugas, tabel dengan perataan, garis, tautan, tautan rujukan, gambar, dan catatan seperti `> [!TIP]`.

HTML mentah sengaja tidak dijalankan dan tampil sebagai teks, karena tulisan bisa dibuka dari tautan orang lain. Yang diizinkan hanya `<kbd>`, `<sub>`, `<sup>`, `<mark>`, `<u>`, dan `<br>`. Catatan kaki dan rumus belum didukung.

Kode diwarnai untuk 24 bahasa, dari JavaScript dan Python sampai GDScript.

## Pintasan

| Tombol                           | Gunanya                                                                |
| -------------------------------- | ---------------------------------------------------------------------- |
| `Ctrl` `B`, `I`, `E`, `K`        | Tebal, miring, kode, tautan                                            |
| `Ctrl` `Alt` `1`, `2`, `3`       | Judul besar, sedang, kecil                                             |
| `Ctrl` `Shift` `7`, `8`, `9`     | Nomor, daftar, tugas                                                   |
| `Ctrl` `Shift` `X`, `.`          | Coret, kutipan                                                         |
| `Enter`                          | Melanjutkan daftar, kutipan, atau baris tabel. Di butir kosong, keluar |
| `Tab`, `Shift` `Tab`             | Menggeser butir daftar, atau pindah sel tabel                          |
| `Ctrl` `V` di atas teks terpilih | Kalau yang ditempel sebuah alamat, teksnya jadi tautan                 |
| `Ctrl` `Z`, `Ctrl` `Shift` `Z`   | Urungkan, ulangi                                                       |

Di Mac, `Ctrl` diganti `⌘`.

## Menjalankan di komputer sendiri

Buka foldernya di VS Code, klik kanan `index.html`, lalu pilih **Open with Live Server**. Atau lewat terminal:

```bash
npx serve .
```

Ujiannya jalan dengan Node 22 ke atas, tanpa memasang apa pun:

```bash
npm test
```

## Isi folder

| Folder        | Isinya                                                                    |
| ------------- | ------------------------------------------------------------------------- |
| `js/markdown` | Membaca Markdown, mengubahnya jadi HTML, dan mewarnai kode                |
| `js/editing`  | Perintah menyunting: memberi tanda, melanjutkan daftar, memindahkan baris |
| `js/editor`   | Kolom teks dan riwayat urungkan                                           |
| `js/preview`  | Kolom hasil: hanya bagian yang berubah yang diperbarui                    |
| `js/jelly`    | Tubuh, warna, gambar, dan perilaku jeli                                   |
| `js/ui`       | Pembagi kolom, panel, balon petunjuk, dan warna halaman                   |

Tulisanmu disimpan di `localStorage` browser dan tidak dikirim ke mana pun.

Huruf: [Google Sans Flex](https://github.com/googlefonts/googlesans-flex) dan [Google Sans Code](https://github.com/googlefonts/googlesans-code), lisensi SIL Open Font License 1.1.
