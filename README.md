# Jurnal Kekayaan

Dasbor budget keluarga per kantong (**demo, memakai data karangan**).

Status: **Tahap 4 (sebagian)** — **transaksi pribadi** (migrasi 11): hanya
pencatat yang melihat catatan, kantong, dan namanya; anggota lain hanya
melihat angkanya ikut ke total pengeluaran rumah tangga. Mode email simulasi
menyusul. Sebelumnya **Tahap 3** — pencatatan pengeluaran (transaksi manual) per kantong
dan dashboard pemakaian: terpakai vs limit, bilah kemajuan, sisa, dan
peringatan "mendekati/melebihi limit" untuk hari ini, minggu ini, dan bulan
ini menurut waktu Jakarta (WIB). Satu pengguna kini hanya boleh punya satu
rumah tangga. Sebelumnya: Tahap 2 (rumah tangga, kode undangan, kantong,
database dijaga RLS) dan Tahap 1 (kerangka, daftar/masuk, keluar).
Fitur Tahap 4 lainnya menyusul.

Teknologi: Next.js (App Router, TypeScript), Tailwind CSS, Supabase, dan
di-deploy ke Vercel. Tampilan mobile-first, bahasa Indonesia, mata uang Rupiah.

---

## 1. Menjalankan di komputer sendiri

Butuh: [Node.js](https://nodejs.org) (disarankan versi LTS terbaru) dan sebuah
project Supabase (lihat bagian 2).

```bash
npm install
```

```bash
cp .env.example .env.local
```

Buka file `.env.local`, lalu isi dua nilainya dari dashboard Supabase
(bagian 2). File ini **tidak ikut ke GitHub**.

```bash
npm run dev
```

Buka <http://localhost:3000> di browser. Anda akan diarahkan ke halaman Masuk.

Perintah lain yang berguna:

| Perintah | Fungsi |
| --- | --- |
| `npm run build` | Mencoba membangun versi produksi (seperti yang dilakukan Vercel) |
| `npm run lint` | Memeriksa kerapian dan kesalahan umum kode |
| `npm test` | Menjalankan tes unit (pembaca angka Rupiah, aturan catatan) dengan `vitest` |

---

## 2. Yang perlu dilakukan di Supabase

> Nama menu di dashboard Supabase bisa berubah dari waktu ke waktu. Jika
> berbeda dari yang tertulis di sini, cari menu yang paling mirip, atau lihat
> dokumentasi resmi Supabase.

1. **Buat project** di <https://supabase.com> (paket gratis cukup untuk demo).
2. **Ambil dua nilai** di *Project Settings → API* (atau *API Keys*):
   - **Project URL** → isi ke `NEXT_PUBLIC_SUPABASE_URL`
   - Kunci **anon** (atau yang bernama **publishable**) → isi ke
     `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - ⚠️ **Jangan** memakai kunci `service_role` / `secret`. Kunci itu
     berkuasa penuh dan tidak boleh ada di aplikasi ini.
3. **Pastikan login email aktif**: *Authentication → Sign In / Providers →
   Email* harus *enabled*.
4. **Atur alamat yang diizinkan** di *Authentication → URL Configuration*:
   - **Site URL**: alamat aplikasi di Vercel (isi setelah deploy, bagian 3).
   - **Redirect URLs**, tambahkan:
     - `http://localhost:3000/auth/callback`
     - `https://NAMA-APP-ANDA.vercel.app/auth/callback`

   Tanpa ini, tautan konfirmasi di email tidak akan mengarah dengan benar.
5. **Pilih: konfirmasi email aktif atau tidak.** Di
   *Authentication → Sign In / Providers → Email* ada opsi *Confirm email*.
   - **Aktif** (bawaan): pengguna baru harus klik tautan di email dulu. Perlu
     diketahui, pengirim email bawaan Supabase dibatasi jumlah emailnya
     (cek dokumentasi Supabase untuk batas terbarunya), sehingga cocok hanya
     untuk uji coba.
   - **Dimatikan**: pengguna langsung masuk setelah daftar. Paling mudah
     untuk demo.

6. **Buat tabel dan aturan keamanannya (baru di Tahap 2).** Buka
   *SQL Editor → New query*, tempel isi tiap file berikut, klik **Run**,
   **berurutan**:

   1. `supabase/migrations/20261218000001_tabel_rumah_tangga.sql`
   2. `supabase/migrations/20261218000002_keamanan_rls.sql`
   3. `supabase/migrations/20261218000003_fungsi_rpc.sql`
   4. `supabase/migrations/20261218000004_batas_dan_perkuatan.sql`
      (jalankan **sebelum** memakai versi aplikasi ini; lihat catatan di
      `supabase/README.md`)
   5. `supabase/migrations/20261218000005_kelola_anggota.sql`
   6. `supabase/migrations/20261218000006_satu_rumah_tangga.sql`
      (satu pengguna = satu rumah tangga; **berhenti dengan pesan jelas**
      dan membatalkan semuanya kalau masih ada akun di lebih dari satu rumah
      tangga, tanpa menghapus apa pun). Untuk database yang sudah berisi
      Tahap 2, **cek dulu** dengan query "langkah a" di `supabase/README.md`
      bagian 1; panduan perbaikan ada di `docs/UJI_PRIVASI.md`.
   7. `supabase/migrations/20261218000007_tabel_transaksi.sql`
      (tabel transaksi + aturan keamanannya)
   8. `supabase/migrations/20261218000008_ringkasan_kantong.sql`
      (perhitungan pemakaian harian/mingguan/bulanan dengan jam WIB)

   Hasil yang benar tiap kali: `Success. No rows returned`. Penjelasan
   lengkap tiap file, cara memeriksa hasilnya, dan cara mengulang dari nol
   ada di [`supabase/README.md`](supabase/README.md).
7. **Jalankan uji privasi** sebelum dipakai: ikuti
   [`docs/UJI_PRIVASI.md`](docs/UJI_PRIVASI.md) (bagian A cukup tempel
   satu file SQL dan butuh sekitar 2 menit).

Tambahan yang disarankan di dashboard Supabase (saya tidak bisa
memeriksanya dari sini; cek sendiri):

- *Authentication → Sign In / Providers*: **Allow anonymous sign-ins** mati.
- Biarkan **Confirm email** menyala, dan aktifkan CAPTCHA/batas laju bawaan
  Supabase bila tersedia di paket Anda (mencegah pendaftaran massal).
- *Settings → API → Exposed schemas*: hanya `public` (jangan `private`).
- Di Vercel, boleh isi `NEXT_PUBLIC_SITE_URL` (alamat situs Anda) agar tautan
  email konfirmasi tidak bergantung pada permintaan yang masuk.

Tidak ada kunci baru yang dibutuhkan di Tahap 2. Aplikasi tetap hanya
memakai kunci **anon/publishable**; kunci `service_role` tidak dipakai di
mana pun.

---

## 3. Yang perlu dilakukan di Vercel

1. Masuk ke <https://vercel.com> dengan akun GitHub, klik **Add New →
   Project**, lalu pilih repo `jurnal-kekayaan-web`.
2. Vercel otomatis mengenali Next.js. Biarkan pengaturan build bawaan.
3. Buka bagian **Environment Variables**, tambahkan dua variabel ini
   (nilainya sama dengan di `.env.local`):
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`

   Biarkan tercentang untuk Production **dan** Preview (supaya Pull Request
   juga bisa dicoba).
4. Klik **Deploy**. Setelah selesai, salin alamat `.vercel.app`-nya, lalu
   kembali ke Supabase (bagian 2 langkah 4) untuk mengisi Site URL dan
   Redirect URLs.

Jika Anda mengubah environment variable di Vercel, lakukan **Redeploy** agar
nilainya terpakai.

---

## 4. Peta file (apa isi tiap file)

```
src/
├── proxy.ts                  "Satpam" di pintu depan: jalan sebelum tiap halaman dibuka
├── lib/
│   ├── supabase/
│   │   ├── env.ts            Membaca URL & kunci Supabase (pesan error jelas bila kosong)
│   │   ├── server.ts         Menyambung ke Supabase dari sisi server
│   │   └── proxy.ts          Isi "satpam": segarkan login, arahkan tamu ke /masuk
│   ├── konstanta.ts          Angka aturan: maks 4 anggota, panjang & karakter nama, batas limit/jumlah/transaksi
│   ├── format.ts             Tulis/baca Rupiah ("Rp1.500.000"; pembaca ketat, tolak pecahan), format kode & tanggal
│   ├── format.test.ts        Tes unit pembaca Rupiah (`npm test`)
│   ├── konstanta.test.ts     Tes unit aturan catatan & nama (`npm test`)
│   ├── waktu.ts              "Hari ini" menurut Jakarta (WIB), bukan jam server
│   ├── tampilan.ts           Pembantu tampilan murni: ikon dari nama kantong, periode terparah, urutan, sisa hari (+ tes)
│   ├── anggaran.ts           Status limit (aman / mendekati ≥90% / melebihi ≥100%) & periode kantong
│   ├── aksi.ts               Tipe hasil formulir + penerjemah galat database ke bahasa Indonesia
│   └── rumah-tangga.ts       Cek login + memuat daftar rumah tangga pengguna
├── app/
│   ├── layout.tsx            Kerangka semua halaman: SATU pembungkus max-w-[480px] untuk header, halaman, dan navigasi bawah; huruf Plus Jakarta Sans lewat next/font
│   ├── globals.css           TOKEN DESAIN gaya "Jurnal Kekayaan v1": warna, radius, huruf (satu-satunya tempat kode warna)
│   ├── page.tsx              BERANDA: hero sisa bulan ini, baris cincin kantong (ketuk = lembar bawah), formulir catat, 20 transaksi terbaru
│   ├── masuk/page.tsx        Halaman Masuk
│   ├── daftar/page.tsx       Halaman Daftar
│   ├── mulai/
│   │   ├── page.tsx          Pilihan: buat rumah tangga baru / gabung dengan kode
│   │   └── actions.ts        Logika buat & gabung (memanggil fungsi database)
│   ├── transaksi/
│   │   └── actions.ts        Tambah, ubah, hapus transaksi (jalan di server)
│   ├── kantong/
│   │   ├── page.tsx          KANTONG (layar pemantau): ringkasan, pil filter, grid kartu sama tinggi
│   │   ├── kelola/page.tsx   Kelola kantong: tambah, ubah, hapus (dengan peringatan jumlah transaksi), contoh kantong
│   │   └── actions.ts        Logika kantong (jalan di server)
│   ├── undang/
│   │   ├── page.tsx          Anggota: kode undangan (khusus pembuat), daftar anggota, tombol Keluar
│   │   └── actions.ts        Buat & batalkan kode
│   └── auth/
│       ├── actions.ts        Logika daftar, masuk, keluar (jalan di server)
│       └── callback/route.ts Menerima klik tautan konfirmasi dari email
└── components/
    ├── Header.tsx            Header + label "Mode demo: pakai data karangan"
    ├── Hero.tsx              Kartu gradien teal di puncak Beranda (angka besar, cincin persen, 3 chip)
    ├── NavBawah.tsx          Navigasi bawah sticky; daftar tab = array ITEM_NAV (Beranda | + Catat | Kantong)
    ├── AnggotaHeader.tsx     Lingkaran inisial anggota di header Beranda (maks 3 + "+N")
    ├── BarisCincinKantong.tsx  Baris cincin yang bisa digeser + lembar bawah (<dialog>) rincian kantong
    ├── CincinPersen.tsx      Cincin persen (SVG) dipakai di hero, baris cincin, dan kartu pantau
    ├── RincianKantong.tsx    Isi lembar bawah: status + bilah harian/mingguan/bulanan
    ├── KartuPantau.tsx       Kartu kantong di halaman Kantong (struktur tetap, sama tinggi)
    ├── IkonKantong.tsx       Ikon SVG sebaris dipilih dari kata kunci nama kantong
    ├── AuthForm.tsx          Formulir Masuk dan Daftar
    ├── FormAksi.tsx          Formulir serbaguna (teks, pilihan, tanggal; pesan galat/sukses, "Memproses...")
    ├── BarisTransaksi.tsx    Satu transaksi berikon + form ubah + konfirmasi hapus
    ├── PesanGalat.tsx        Kotak coral untuk galat satu halaman
    └── gaya.ts               Kelas Tailwind yang dipakai bersama (input, kartu, tombol, kotak pesan)

supabase/
├── README.md                 Urutan menjalankan SQL + penjelasan + cara memeriksa
├── migrations/               SQL yang Anda tempel manual ke SQL Editor (urut 1 sampai 9, lalu 11; nomor 10 dikosongkan untuk perbaikan lain)
└── tests/uji_privasi.sql     Uji otomatis: 377 pemeriksaan privasi, kode, satu-rumah-tangga, transaksi, periode WIB, laporan, transaksi pribadi

docs/
├── UJI_PRIVASI.md            Langkah uji privasi tertulis (otomatis + tiga akun)
└── tampilan/                 Screenshot sebelum/sesudah gaya v1 (lebar 390px, data karangan)
```

File konfigurasi di luar `src/`:

- `.env.example` — daftar variabel rahasia yang dibutuhkan (**tanpa nilai**).
- `.gitignore` — daftar file yang tidak boleh masuk GitHub (termasuk `.env.local`).
- `next.config.ts`, `tsconfig.json`, `eslint.config.mjs` — pengaturan alat.
- `package.json` — daftar paket yang dipakai.
- `vitest.config.ts` — pengaturan alat tes unit (`npm test`).

## 5. Keputusan teknis (singkat)

- **Login lewat server (Server Action)**: kata sandi dikirim ke Supabase lewat
  server aplikasi; tidak ada kunci rahasia di kode.
- **Cookie sesi** dikelola paket resmi `@supabase/ssr`. Sesi diperiksa dengan
  `getUser()` (bertanya langsung ke Supabase), bukan sekadar membaca cookie.
- **Dua lapis penjagaan**: `proxy.ts` (cepat, untuk alur pengguna) *dan*
  pemeriksaan ulang di halaman itu sendiri.
- **Fitur `cacheComponents` dimatikan**: template bawaan Next.js
  menyalakannya, tapi itu menambah aturan rumit untuk halaman login.
- **Mode terang saja** untuk sementara, agar tampilan sederhana.
- Alamat halaman berbahasa Indonesia: `/masuk` dan `/daftar`.

### Keputusan teknis Tahap 2

- **Dua gembok di database**: `GRANT` (izin tabel, hanya untuk `authenticated`,
  `anon` tidak dapat apa pun) **dan** RLS (izin per baris). Detail di
  `supabase/README.md`.
- **Tindakan sensitif lewat fungsi database (RPC)**, bukan tabel langsung:
  buat rumah tangga, buat kode undangan, gabung dengan kode, kantong contoh.
  Pengguna tidak bisa membaca tabel kode undangan sama sekali; yang bisa
  dilihat pembuat hanyalah kode rumah tangganya sendiri.
- **Kode undangan**: 16 karakter acak (0-9/A-F, ±1,8×10^19 kemungkinan),
  sekali pakai, 7 hari. Disimpan apa adanya, jadi pembuat bisa melihat lagi
  kode yang belum terpakai (kompromi: lebih praktis, tetapi bocor bila
  database bocor; kode berumur pendek dan sekali pakai).
- **Rumah tangga yang sedang dibuka** ditentukan oleh `?rt=...` di alamat,
  bukan cookie. Nilai ngawur atau milik orang lain diabaikan (kembali ke
  rumah tangga pengguna). Sejak migrasi 6 pengguna hanya punya satu rumah
  tangga, jadi `?rt=` sebenarnya tidak lagi perlu; sengaja dibiarkan agar
  perubahan Tahap 3 tetap kecil (bisa dirapikan di tahap lain).
- **Limit harian/mingguan** adalah kolom hitungan otomatis di database
  (bulanan ÷ 30; bulanan × 7 ÷ 30), dibulatkan ke Rupiah terdekat. Jadi tidak
  mungkin tidak sinkron dengan limit bulanan. Hanya untuk kantong "variabel".
- **Uang = bilangan bulat Rupiah** (`bigint`), tanpa sen.
- **Semua anggota** (bukan hanya pembuat) boleh menambah/mengubah/menghapus
  kantong; hanya **pembuat** yang boleh membuat/membatalkan kode undangan.
- **Tombol "Pakai contoh kantong"** hanya bisa dipakai selama rumah tangga
  belum punya kantong (mencegah dobel saat terpencet dua kali).
- **Batas jumlah** (migrasi 4): 5 kode aktif per rumah tangga, 50 kantong per
  rumah tangga. (Batas "5 rumah tangga per pembuat" dicabut di migrasi 6.) Kode salah: 10 kali per 15
  menit per pengguna. Akun anonim ditolak. Nama menolak karakter tak terlihat.
- **Pembuat bisa mengeluarkan anggota** (migrasi 5) dan melihat email anggota
  lewat fungsi `daftar_anggota`. Bila pembuat hilang (akunnya dihapus),
  anggota tertua otomatis jadi pembuat.
- **Header keamanan** di `next.config.ts` (tidak boleh dimuat dalam iframe,
  `nosniff`, dll). Content-Security-Policy penuh sengaja belum dipasang
  karena risiko merusak skrip bawaan Next.js; bisa jadi tugas lanjutan.
- **Satu pengguna, satu rumah tangga** (migrasi 6, Tahap 3): dijaga indeks
  unik di database, bukan hanya oleh aplikasi. `buat_rumah_tangga` dan
  `gabung_dengan_kode` menjawab `sudah_punya_rumah_tangga` bila sudah punya
  (kode tidak hangus). Pengguna yang dikeluarkan boleh membuat/bergabung lagi.
  Alasannya: layar transaksi dan sisa limit selalu menunjuk satu rumah tangga
  yang jelas, dan Beranda tidak butuh pemilih rumah tangga lagi.
### Keputusan teknis Tahap 3

- **Transaksi** (`public.transaksi`, migrasi 7): uang `bigint` Rupiah, wajib
  > 0 dan ≤ **Rp1.000.000.000** per transaksi (batas wajar agar salah ketik
  seperti kelebihan nol tidak merusak angka; bisa dinaikkan lewat migrasi baru
  bila perlu). Catatan ≤ 100 karakter, tanpa baris baru atau karakter tak
  terlihat. Tanggal tidak boleh di masa depan menurut **WIB** dan tidak
  sebelum 1 Jan 2000. Semua aturan ini dijaga di database, bukan hanya di form.
- **Batas 1.000 transaksi per rumah tangga**: angka ini keputusan saya, bukan
  aturan baku. Alasannya: keluarga yang mencatat ±10 transaksi per hari akan
  mencapai 1.000 dalam ±3 bulan, cukup untuk uji dan demo, sementara satu
  rumah tangga nakal tidak bisa memenuhi database. Sebelum Tahap 4 sebaiknya
  ditinjau lagi (mis. arsip, atau batas per bulan). Penjaganya trigger yang
  mengunci per rumah tangga, jadi dua permintaan serentak tidak bisa melewati
  batas.
- **Kantong dan transaksi harus satu rumah tangga**: kunci asing gabungan
  `(kantong_id, rumah_tangga_id)`, jadi transaksi tidak mungkin menunjuk
  kantong rumah tangga lain, bahkan jika aplikasi salah. Menghapus kantong ikut
  menghapus transaksinya (`on delete cascade`); halaman Kelola kantong
  memperingatkan jumlahnya lebih dulu.
- **`dicatat_oleh` tidak bisa dipalsukan** (tiga lapis): (1) tidak ada izin
  `GRANT` untuk menulis/mengubah kolom itu, (2) trigger memaksanya menjadi
  pengguna yang login, (3) policy insert mensyaratkan nilainya = pengguna yang
  login. Kolom `rumah_tangga_id`, `id`, dan `dibuat_pada` juga terkunci saat
  diubah. Aplikasi tidak pernah mengirim `dicatat_oleh`.
- **Siapa pencatatnya**: fungsi `daftar_pencatat` mengembalikan hanya bagian
  email sebelum "@" dan hanya untuk anggota rumah tangga yang sama; tabel
  `auth.users` tetap tertutup. Konsekuensinya sesama anggota bisa melihat
  bagian depan email satu sama lain (sudah begitu sebelumnya bagi pembuat
  lewat `daftar_anggota`). Bila pencatat sudah dikeluarkan, ditulis
  "mantan anggota"; bila akunnya dihapus, "akun yang sudah dihapus".
- **Transaksi pribadi** (Tahap 4b, migrasi 11). Rancangan di komentar migrasi 7
  ("cukup ganti policy") ternyata **tidak cukup**: fungsi laporan berhak-pemanggil
  akan ikut menyembunyikan angkanya, dan anggota lain masih bisa mengubah atau
  menghapus baris pribadi secara buta. Yang dibangun sekarang: kolom `pribadi`;
  policy lihat, ubah, dan hapus yang sama (baris pribadi hanya untuk
  pencatatnya, anggota lain mendapat "0 baris" seperti id yang tidak ada);
  trigger agar hanya pencatat yang bisa membalik penanda; satu fungsi
  `SECURITY DEFINER` (`private.jumlah_pribadi_lain`) yang hanya mengembalikan
  **tanggal dan jumlah** pribadi anggota LAIN; dan pembersih yang menghapus
  transaksi pribadi anggota yang keluar atau akunnya dihapus.
  - **Keputusan produk:** angka pribadi anggota lain hanya ikut ke **total**
    (hero Beranda, total di Kantong, batang harian dan total bulan di Laporan,
    dan jatah harian). Tidak masuk ke kantong mana pun, jadi **angka per kantong
    bisa berbeda antar anggota** (ada catatan kecil di layar).
  - **Bocoran yang sengaja masih ada:** anggota lain tahu tanggal dan jumlah
    (jumlah per hari; bila hanya satu transaksi pribadi hari itu, jumlahnya
    persis). Pada rumah tangga 2 orang, pencatatnya pasti yang satunya. Menjadikan
    transaksi bersama sebagai pribadi (atau sebaliknya) terlihat sebagai angka
    yang berpindah. Menghapus kantong ikut menghapus transaksi pribadi di
    dalamnya (kantongnya terlihat siapa saja, isinya tidak). Batas 1.000
    transaksi menghitung semua baris, termasuk pribadi yang tak terlihat.
    Pemilik proyek Supabase tetap bisa melihat semuanya lewat SQL Editor.
  - Aplikasi hanya memanggil `laporan_pribadi_lain` dan `ringkasan_pribadi_lain`
    (berhak-pemanggil; hanya meneruskan ke fungsi inti). `laporan_harian` dan
    `ringkasan_kantong` tidak berubah dan kini otomatis hanya memuat transaksi
    bersama dan milik sendiri.
- **Zona waktu WIB**: server (Vercel) dan database berjalan dengan UTC, dan
  00.00 WIB = 17.00 UTC hari sebelumnya, sehingga jam server membuat transaksi
  tengah malam masuk hari yang salah. Karena itu "hari ini", awal minggu
  (**Senin**), dan awal bulan dihitung di **satu fungsi database**
  (`ringkasan_kantong`) dengan `Asia/Jakarta`; sisi aplikasi memakai
  `Intl.DateTimeFormat` berzona Jakarta hanya untuk tanggal bawaan form.
  `transaksi.tanggal` bertipe `date` (tanggal kalender), jadi perbandingannya
  tidak terpengaruh zona waktu. Fungsi inti menerima "waktu acuan" sehingga
  bisa diuji dengan jam palsu.
- **Fungsi dan view aman**: `ringkasan_kantong` bukan `SECURITY DEFINER`
  (berjalan dengan hak pemanggil, jadi RLS tetap berlaku) dan memeriksa
  keanggotaan sendiri. Tidak ada view yang dibuat.
- **Peringatan limit**: ≥ 90% = kuning "Mendekati limit"; **≥ 100% = merah
  "Melebihi limit"** (tepat 100% sudah dianggap melebihi, sesuai permintaan).
  Kantong variabel (Makan, Transportasi, Hiburan, atau yang dicentang
  "variabel") menampilkan harian, mingguan, bulanan dan lencananya menyebut
  periode pemicu; kantong biasa hanya bulanan.
- **Satu rumah tangga per pengguna** (migrasi 6) sudah dijelaskan di Tahap 2
  di atas; `?rt=` sengaja masih dipertahankan agar perubahan kecil.
- **Migrasi 6 bersifat "semua atau tidak sama sekali"**: dibungkus
  `begin; ... commit;`. Bila pemeriksaan data lama menemukan akun dobel,
  indeks lama tidak terbuang dan fungsi lama tidak terganti.
- **Pembaca angka Rupiah ketat** (`periksaRupiah` / `bacaRupiah`): titik hanya
  dianggap pemisah ribuan bila membentuk kelompok tepat 3 angka
  (`1.500.000`). `25.5`, `25.50`, `1.50`, `12,50`, dan `0.500` **ditolak
  dengan pesan jelas**, tidak diam-diam diubah arti. Tanda minus, huruf, dan
  isian kosong juga punya pesan sendiri. Berlaku untuk jumlah transaksi dan
  limit kantong.
- **Aturan catatan transaksi** melarang juga U+2028, U+2029, U+061C, U+00AD,
  dan U+3164 (di database dan di aplikasi sekaligus). Aturan **nama**
  sengaja tidak diubah karena constraint-nya ada di migrasi 4.

### Yang belum ada

- **Belum ada** (tidak diminta di Tahap 2): keluar sendiri dari rumah tangga,
  menghapus/mengganti nama rumah tangga. Seorang anggota nakal masih bisa
  menghapus kantong (semua anggota memang boleh mengubah kantong); satu-satunya
  pemulihan saat ini adalah pembuat mengeluarkannya, lalu membuat ulang kantong
  (belum ada "tempat sampah"/riwayat).

---

## 6. Catatan untuk tahap berikutnya (database)

Project Supabase ini **mengaktifkan RLS otomatis** pada tabel baru, tetapi
**tidak memberi akses API otomatis**. Artinya setiap tabel yang dibuat lewat
SQL harus punya **dua hal** sekaligus:

1. **`GRANT` eksplisit** — izin tingkat dasar agar API boleh menyentuh tabel
   (hanya untuk `authenticated`).
2. **Policy RLS yang jelas** — aturan baris mana yang boleh dilihat/diubah.

Tanpa `GRANT`, API menolak akses walau policy sudah benar. Tanpa policy, tabel
yang RLS-nya aktif terlihat kosong. Di Tahap 2 pola ini sudah diterapkan
untuk 4 tabel; **contoh nyatanya ada di
`supabase/migrations/20261218000002_keamanan_rls.sql`** (jauh lebih lengkap
daripada contoh sederhana di Tahap 1). Tabel baru di Tahap 3 (transaksi)
sebaiknya meniru polanya: kolom `rumah_tangga_id`, lalu policy
`private.adalah_anggota(rumah_tangga_id)`.
