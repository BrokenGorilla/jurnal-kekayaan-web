# Jurnal Kekayaan

Dasbor budget keluarga per kantong (**demo, memakai data karangan**).

Yang sudah ada sekarang: daftar dan masuk, rumah tangga (sampai 4 anggota,
diundang dengan kode), kantong dengan limit, pencatatan pengeluaran, pantauan
pemakaian terhadap limit (hari ini, minggu ini, bulan ini menurut waktu
Jakarta/WIB), laporan mingguan dan bulanan, dan **mode email simulasi**
(mencatat pengeluaran dari email contoh karangan). Semua transaksi terlihat
oleh semua anggota rumah tangga. Menu "Rencana" masih halaman penanda
("Segera hadir"). Yang belum ada tercantum jujur di
[Rencana pasca-proyek](#rencana-pasca-proyek).

Teknologi: Next.js (App Router, TypeScript), Tailwind CSS, Supabase, dan
di-deploy ke Vercel. Tampilan mobile-first, bahasa Indonesia, mata uang Rupiah.

Isi: [Cara memakai](#cara-memakai) ·
[Mode demo](#mode-demo-pakai-data-karangan) ·
[Diagram solusi](#diagram-solusi) ·
[1. Menjalankan](#1-menjalankan-di-komputer-sendiri) ·
[2. Supabase](#2-yang-perlu-dilakukan-di-supabase) ·
[3. Vercel](#3-yang-perlu-dilakukan-di-vercel) ·
[4. Peta file](#4-peta-file-apa-isi-tiap-file) ·
[5. Keputusan teknis](#5-keputusan-teknis-singkat) ·
[Rencana pasca-proyek](#rencana-pasca-proyek)

---

## Cara memakai

Panduan ini untuk pengguna biasa; tidak perlu tahu cara membuat program.

1. **Daftar.** Buka alamat aplikasi, pilih *Daftar*, isi email dan kata sandi
   (minimal 8 karakter). Jika aplikasi meminta konfirmasi email, klik tautan
   di email yang dikirim, lalu *Masuk*.
2. **Buat atau gabung rumah tangga.** Akun baru akan diminta memilih:
   *buat rumah tangga baru* (beri nama), atau *gabung dengan kode undangan*
   dari pembuat rumah tangga. Satu akun hanya boleh berada di satu rumah
   tangga.
3. **Siapkan kantong.** Kantong adalah pos pengeluaran dengan batas bulanan
   (limit), misalnya Makan atau Transportasi. Di Beranda, tekan **Pakai contoh
   kantong** untuk 9 kantong siap pakai, atau buat sendiri lewat *Kelola
   kantong*. Limit dan nama bisa diubah kapan saja. Ikon kantong dipilih
   otomatis dari namanya; untuk memilih ikon sendiri, buka kantongnya, tekan
   **Kelola**, lalu pilih salah satu dari 10 ikon (atau **Otomatis**).
4. **Catat pengeluaran.** Tekan tombol **+ Catat** di bawah, pilih kantong,
   isi jumlah (angka bulat Rupiah, misalnya `25000` atau `25.000`), catatan
   (boleh kosong), dan tanggal. Tanggal tidak boleh di masa depan.
5. **Pantau.** Beranda menunjukkan sisa bulan ini dan cincin persen tiap
   kantong. Persen di cincin selalu terhadap jatah **bulanan**. Kuning berarti
   mendekati limit (90% ke atas, termasuk tepat 100%), merah berarti sudah
   **lebih dari** limit. Kantong bertanda "variabel" juga dipantau per hari
   dan per minggu; kalau limit harian atau mingguannya terlewati, itu
   tampil sebagai tulisan ("Melebihi limit harian"), bukan di persen cincin. Menu **Kantong** memuat kartu tiap
   kantong beserta halaman rinciannya; menu **Laporan** menampilkan belanja
   per minggu dan per bulan.
6. **Koreksi.** Ketuk sebuah transaksi untuk melihat rincian, memindahkan ke
   kantong lain, mengubah, atau menghapusnya. Semua anggota rumah tangga
   boleh melakukannya, bukan hanya yang mencatat.
7. **Undang keluarga.** Ketuk lingkaran inisial anggota di Beranda untuk
   membuka halaman Anggota. Pembuat rumah tangga bisa membuat kode undangan
   (sekali pakai, berlaku 7 hari), membatalkannya, dan mengeluarkan anggota.
   Maksimal 4 anggota.
8. **Tarik email (simulasi).** Di Beranda, ketuk kartu **Tarik dari email**
   (berlabel *SIMULASI*). Anda akan melihat enam email karangan (struk kopi,
   ojek, token listrik, belanja, langganan, apotek) dengan tanggal yang
   selalu baru. Ketuk **Tarik jadi transaksi** pada salah satunya: kantong,
   jumlah, catatan, dan tanggal sudah terisi dari email. Kantong hanyalah
   **saran**; ganti bila tidak cocok, periksa isiannya, lalu **Simpan
   transaksi**. Transaksinya muncul di Beranda dan Laporan seperti catatan
   biasa, dan email itu ditandai **Sudah ditarik**. Tidak ada email
   sungguhan yang dibaca: ini hanya untuk mencoba alurnya.

Bila ada pesan galat berwarna merah, bacalah: pesannya menyebut apa yang
perlu diperbaiki (misalnya jumlah terlalu besar atau kantong sudah dihapus).

## Mode demo: pakai data karangan

Aplikasi ini adalah **demo**. Label "Mode demo: pakai data karangan" tampil di
setiap halaman, dan itu sungguh-sungguh:

- **Jangan memasukkan data keuangan asli.** Pakai nama, angka, dan email
  karangan. Rencananya data asli kelak disimpan di project Supabase yang
  terpisah (lihat [Rencana pasca-proyek](#rencana-pasca-proyek)).
- **Kantong contoh** (9 kantong, dengan asumsi gaji UMP Jakarta
  Rp5.730.000 per bulan) dibuat dengan satu tombol di Beranda.
- **Email simulasi** adalah enam email karangan dengan merek dan nama fiktif
  dan alamat `example.com` (domain yang memang disediakan untuk contoh).
  Tanggalnya dihitung dari "hari ini" menurut WIB. Tebakan kantong hanya
  saran. Menyimpannya memakai jalur yang sama dengan formulir catat biasa
  (aksi `tambahTransaksi`), sehingga aturan dan penjagaan database yang sama
  berlaku. Kodenya: `src/lib/email-simulasi.ts` (+ tes) dan `src/app/email/`.
- **Kotak masuk** (`/kotak-masuk`) menampung transaksi hasil impor yang belum
  punya kantong; semua anggota rumah tangga bisa melihat dan mengelolanya.
  Isinya bisa dikategorikan (satu per satu, atau massal lewat aturan kata
  kunci), dikoreksi, atau dibuang. `/kotak-masuk/atur` mengelola aturan kata
  kunci (maks 100) dan sumber email (maks 20). Lonceng di header Beranda
  menampilkan jumlah yang menunggu. Baris masuk lewat tombol "Isi contoh kotak
  masuk" (4 transaksi karangan) atau impor Google Sheet.
- **Impor Google Sheet** (opsional, mati bila variabel `NEXT_PUBLIC_GOOGLE_*`
  kosong): pengguna login Google, memilih file, meninjau, lalu mengimpor tab
  `Transaksi`. Izinnya hanya `drive.file`; Sheet dibaca di browser dan token
  tidak disimpan. Kodenya: `src/lib/google.ts`, `src/lib/sheet.ts`,
  `src/components/ImporGoogle.tsx`. Kotak masuk: `src/lib/impor.ts` (+ tes), `src/app/kotak-masuk/`; DB:
  migrasi 14.
- Uji otomatis database memakai akun palsu berdomain `uji.invalid`.
- Fitur belum ada di mana pun di aplikasi yang tidak tercantum di atas:
  misalnya tarik email langsung dari aplikasi, notifikasi, dan Rencana keuangan.

## Diagram solusi

```mermaid
flowchart TB
    P["Pengguna<br/>(HP / browser)"]

    subgraph V["Vercel: Next.js (region Singapura)"]
        direction TB
        SA["Halaman dan Server Action<br/>(kode berjalan di server)"]
        PX["proxy.ts: menyegarkan sesi,<br/>mengarahkan tamu ke /masuk"]
    end

    subgraph S["Supabase"]
        direction TB
        AU["Auth<br/>(email + kata sandi)"]
        DB[("Postgres<br/>RLS di setiap tabel")]
    end

    P -- "HTTPS" --> PX --> SA
    SA -- "login / daftar" --> AU
    SA -- "kunci anon + token login pengguna" --> DB
    AU -. "menerbitkan token sesi (cookie)" .-> P

    subgraph N["Catatan keamanan"]
        direction TB
        N1["1. RLS aktif di setiap tabel"]
        N2["2. GRANT hanya untuk authenticated"]
        N3["3. Fungsi pembaca angka SECURITY INVOKER"]
        N4["4. Tanpa kunci service_role"]
        N5["5. Kode undangan 16 hex, sekali pakai, 7 hari"]
        N1 ~~~ N2 ~~~ N3 ~~~ N4 ~~~ N5
    end
    DB -.- N
```

Cara membaca: pengguna hanya berbicara dengan aplikasi di Vercel. Aplikasi
menyambung ke Supabase dengan kunci **anon** (publik) ditambah identitas login
pengguna itu sendiri, sehingga **database sendirilah yang memutuskan** baris
mana yang boleh dilihat. Kalau kode aplikasi salah sekalipun, aturan di
database tetap berlaku.

Catatan keamanan, dengan penjelasan jujur:

1. **RLS di setiap tabel**: `rumah_tangga`, `anggota_rumah_tangga`,
   `kode_undangan`, `kantong`, `transaksi`, dan tabel percobaan gabung.
2. **`GRANT` hanya untuk `authenticated`**: pengunjung belum login tidak punya
   izin apa pun atas tabel dan fungsi.
3. **`SECURITY INVOKER` untuk fungsi pembaca angka** (`ringkasan_kantong`,
   `laporan_harian`, `pakai_contoh_kantong`): berjalan dengan hak pemanggil,
   jadi RLS tetap berlaku. Fungsi lain **sengaja `SECURITY DEFINER`** karena
   memang butuh hak lebih (membuat dan bergabung ke rumah tangga, kode
   undangan, kelola anggota, penjaga trigger, dan satu fungsi di migrasi 11
   yang belum dipakai aplikasi). Daftarnya ada di `supabase/migrations/` dan
   `supabase/README.md`; aturan keanggotaan diuji di `supabase/tests/`.
4. **Tanpa `service_role`**: kunci itu tidak ada di kode, riwayat git, maupun
   konfigurasi yang dibutuhkan.
5. **Kode undangan**: 16 karakter acak 0-9/A-F, sekali pakai, berlaku 7 hari,
   dengan batas percobaan salah (10 kali per 15 menit per pengguna).
   Kompromi yang diketahui: kode disimpan apa adanya (lihat bagian 5).

Region Singapura diatur di dashboard Vercel (tidak ada `vercel.json` di repo
ini), jadi periksa pengaturannya di sana.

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
│   ├── email-simulasi.ts     6 email karangan (example.com), tanggal relatif WIB, tebakan kantong, tanda "sudah ditarik" (+ tes)
│   ├── tampilan.ts           Pembantu tampilan murni: daftar ikon dan pilihIkon (pilihan pengguna atau dari nama), periode terparah, urutan, sisa hari (+ tes)
│   ├── anggaran.ts           Status limit (aman / mendekati ≥90% / melebihi >100%) & periode kantong
│   ├── aksi.ts               Tipe hasil formulir + penerjemah galat database ke bahasa Indonesia
│   └── rumah-tangga.ts       Cek login + memuat daftar rumah tangga pengguna
├── app/
│   ├── layout.tsx            Kerangka semua halaman: SATU pembungkus max-w-[480px] untuk header, halaman, dan navigasi bawah; huruf Plus Jakarta Sans lewat next/font
│   ├── globals.css           TOKEN DESAIN gaya "Jurnal Kekayaan v1": warna, radius, huruf (satu-satunya tempat kode warna)
│   ├── (beranda)/            Beranda di alamat "/" (nama dalam kurung tidak ikut jadi alamat)
│   │   ├── loading.tsx       Kerangka abu-abu Beranda; file loading.tsx serupa ada di kantong, kantong/[id], kantong/kelola, laporan, email, undang
│   │   └── page.tsx          BERANDA: hero sisa bulan ini, baris cincin kantong (ketuk = lembar bawah), formulir catat, 20 transaksi terbaru
│   ├── masuk/page.tsx        Halaman Masuk
│   ├── daftar/page.tsx       Halaman Daftar
│   ├── mulai/
│   │   ├── page.tsx          Pilihan: buat rumah tangga baru / gabung dengan kode
│   │   └── actions.ts        Logika buat & gabung (memanggil fungsi database)
│   ├── transaksi/
│   │   └── actions.ts        Tambah, ubah, hapus transaksi (jalan di server)
│   ├── email/page.tsx        TARIK EMAIL (SIMULASI): 6 email karangan, formulir terisi, disimpan lewat tambahTransaksi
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
    ├── Kerangka.tsx          Balok abu-abu berdenyut, bahan semua file loading.tsx
    ├── Hero.tsx              Kartu gradien teal di puncak Beranda (angka besar, cincin persen, 3 chip)
    ├── NavBawah.tsx          Navigasi bawah sticky; daftar tab = array ITEM_NAV (Beranda | + Catat | Kantong)
    ├── AnggotaHeader.tsx     Lingkaran inisial anggota di header Beranda (maks 3 + "+N")
    ├── BarisCincinKantong.tsx  Baris cincin yang bisa digeser + lembar bawah (<dialog>) rincian kantong
    ├── CincinPersen.tsx      Cincin persen (SVG) dipakai di hero, baris cincin, dan kartu pantau
    ├── RincianKantong.tsx    Isi lembar bawah: status + bilah harian/mingguan/bulanan
    ├── KartuPantau.tsx       Kartu kantong di halaman Kantong (struktur tetap, sama tinggi)
    ├── IkonKantong.tsx       Ikon SVG sebaris: pilihan pengguna (kolom `ikon`) atau, bila kosong, dari kata kunci nama kantong
    ├── AuthForm.tsx          Formulir Masuk dan Daftar
    ├── FormAksi.tsx          Formulir serbaguna (teks, pilihan, tanggal; pesan galat/sukses, "Memproses...")
    ├── BarisTransaksi.tsx    Satu transaksi berikon + form ubah + konfirmasi hapus
    ├── PesanGalat.tsx        Kotak coral untuk galat satu halaman
    └── gaya.ts               Kelas Tailwind yang dipakai bersama (input, kartu, tombol, kotak pesan)

supabase/
├── README.md                 Urutan menjalankan SQL + penjelasan + cara memeriksa
├── migrations/               SQL yang Anda tempel manual ke SQL Editor (urut 1 sampai 9, lalu 11; nomor 10 sengaja dikosongkan)
└── tests/uji_privasi.sql     Uji otomatis: 501 pemeriksaan privasi, kode, satu-rumah-tangga, transaksi, periode WIB, laporan, kolom pribadi, ikon, kotak masuk impor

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
- **Cookie sesi** dikelola paket resmi `@supabase/ssr`. Sesi tidak
  pernah dipercaya hanya dari cookie. `proxy.ts` dan semua Server Action memakai
  `getUser()` (bertanya langsung ke Supabase, tahu kalau sesi dicabut). Halaman
  memakai `getClaims()` (memeriksa tanda tangan token), yang tidak perlu bertanya
  lagi ke Supabase kalau project memakai kunci JWT asimetris (ECC/RSA).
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
- **Transaksi pribadi: disiapkan di database, TIDAK dipakai aplikasi.**
  Migrasi 11 menambah kolom `pribadi`, policy yang menyembunyikan baris pribadi
  dari anggota lain, dan fungsi agregat untuk angkanya. Keputusan produk:
  aplikasi tidak memakainya, jadi **semua transaksi bersama dan terlihat semua
  anggota rumah tangga**. Rancangan lama di komentar migrasi 7 ("cukup ganti
  policy") ternyata tidak cukup, dan sudah digantikan oleh migrasi 11. Rincian
  dan catatan kehati-hatian ada di `supabase/README.md`. Migrasi 12 menutup
  celah pemanggilan API langsung: sebuah saklar di database (selalu `false`)
  membuat penjaga kolom menolak `pribadi = true`, sampai fitur ini benar-benar
  dibangun.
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
- **Peringatan limit**: ≥ 90% = kuning "Mendekati limit"; **> 100% = merah
  "Melebihi limit"** (tepat 100% = jatah habis, belum dianggap melebihi).
  Cincin dan persen di kartu selalu memakai jatah bulanan; peringatan harian
  atau mingguan cukup berupa tulisan ("Melebihi limit harian").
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

---

## Rencana pasca-proyek

Bagian ini adalah **daftar niat, bukan janji**. Tidak satu pun dari ini sudah
ada di aplikasi, tidak ada tenggat, dan urutannya belum pasti. Yang sudah
berjalan tercantum di bagian atas dokumen ini.

### Tarik email Gmail sungguhan (arsitektur belum diputuskan)

Sekarang hanya ada [mode simulasi](#mode-demo-pakai-data-karangan). Untuk email
sungguhan ada dua kandidat; **belum dipilih**, dan keduanya perlu dikaji
lebih dulu (terutama soal izin dan privasi):

| | Kandidat A: skrip di Google pengguna | Kandidat B: aplikasi membaca Sheet pengguna |
| --- | --- | --- |
| Gagasan | Skrip (mis. Google Apps Script) berjalan di akun Google pengguna sendiri, membaca email struk/tagihan, lalu **mendorong data bersih** (tanggal, jumlah, catatan) ke aplikasi | Skrip di akun pengguna menulis data bersih ke **Google Sheet** milik pengguna; aplikasi membaca Sheet itu setelah pengguna **login dengan Google** |
| Keuntungan yang diharapkan | Aplikasi tidak pernah memegang akses ke kotak masuk; hanya menerima data yang sudah disaring | Tidak perlu membuka pintu masuk baru untuk skrip; pengguna bisa melihat dan menyunting Sheet-nya sendiri |
| Hal yang perlu dipikirkan | Cara aplikasi menerima dorongan data dengan aman (tanpa kunci `service_role`), mencegah penyalahgunaan dan data ganda | Login Google dan izin membaca Sheet; verifikasi aplikasi oleh Google mungkin dibutuhkan; ketergantungan pada format Sheet |

Apa pun pilihannya, tujuannya sama: aplikasi **tidak membaca seluruh email**,
dan hasilnya tetap lewat pemeriksaan yang sama dengan pencatatan manual.

### Fitur dan perbaikan lain

- **Rencana keuangan**: menu "Rencana" saat ini hanya halaman penanda
  ("Segera hadir"). Isi fiturnya belum dirancang.
- **Supabase terpisah untuk data asli**: project demo ini hanya untuk data
  karangan. Penggunaan sungguhan direncanakan di project Supabase lain
  (lengkap dengan pengaturan, uji privasi, dan pencadangan sendiri).
- **Perbaikan temuan reviu keamanan tingkat Low nomor 2 sampai 4**: nomor 1
  sudah dikerjakan (ubah transaksi hanya mengirim kolom yang berubah).
  Rincian nomor 2-4 tidak tercatat di repo ini; lihat catatan reviu yang
  terkait sebelum mengerjakannya.
- **Notifikasi** (misalnya peringatan mendekati limit): belum dirancang.
