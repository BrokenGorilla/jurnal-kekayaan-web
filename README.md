# Jurnal Kekayaan

Dasbor budget keluarga per kantong (**demo, memakai data karangan**).

Status: **Tahap 2** — rumah tangga (buat baru atau gabung dengan kode
undangan), kantong anggaran beserta limitnya, dan database Supabase yang
dijaga RLS. Sebelumnya (Tahap 1): kerangka aplikasi, daftar/masuk dengan
email + kata sandi, dan tombol keluar. Transaksi dan dashboard menyusul di
Tahap 3.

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
      kalau masih ada akun di lebih dari satu rumah tangga, tanpa menghapus
      apa pun; lihat panduan di `docs/UJI_PRIVASI.md`)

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
│   ├── konstanta.ts          Angka aturan: maks 4 anggota, panjang & karakter nama, batas limit/jumlah
│   ├── format.ts             Tulis/baca Rupiah ("Rp1.500.000"), format kode & tanggal
│   ├── aksi.ts               Tipe hasil formulir + penerjemah galat database ke bahasa Indonesia
│   └── rumah-tangga.ts       Cek login + memuat daftar rumah tangga pengguna
├── app/
│   ├── layout.tsx            Kerangka semua halaman (header + lebar ala ponsel)
│   ├── globals.css           Warna dan gaya dasar
│   ├── page.tsx              BERANDA: daftar kantong + limit, pemilih rumah tangga
│   ├── masuk/page.tsx        Halaman Masuk
│   ├── daftar/page.tsx       Halaman Daftar
│   ├── mulai/
│   │   ├── page.tsx          Pilihan: buat rumah tangga baru / gabung dengan kode
│   │   └── actions.ts        Logika buat & gabung (memanggil fungsi database)
│   ├── kantong/
│   │   ├── page.tsx          Kelola kantong: tambah, ubah, hapus, contoh kantong
│   │   └── actions.ts        Logika kantong (jalan di server)
│   ├── undang/
│   │   ├── page.tsx          Kode undangan (khusus pembuat rumah tangga)
│   │   └── actions.ts        Buat & batalkan kode
│   └── auth/
│       ├── actions.ts        Logika daftar, masuk, keluar (jalan di server)
│       └── callback/route.ts Menerima klik tautan konfirmasi dari email
└── components/
    ├── Header.tsx            Header + label "Mode demo: pakai data karangan"
    ├── AuthForm.tsx          Formulir Masuk dan Daftar
    ├── FormAksi.tsx          Formulir serbaguna Tahap 2 (pesan galat/sukses, "Memproses...")
    ├── PesanGalat.tsx        Kotak merah untuk galat satu halaman
    └── gaya.ts               Kelas Tailwind yang dipakai bersama

supabase/
├── README.md                 Urutan menjalankan SQL + penjelasan + cara memeriksa
├── migrations/               SQL yang Anda tempel manual ke SQL Editor (urut 1 sampai 6)
└── tests/uji_privasi.sql     Uji otomatis: 117 pemeriksaan privasi, kode undangan, satu-rumah-tangga

docs/
└── UJI_PRIVASI.md            Langkah uji privasi tertulis (otomatis + dua akun)
```

File konfigurasi di luar `src/`:

- `.env.example` — daftar variabel rahasia yang dibutuhkan (**tanpa nilai**).
- `.gitignore` — daftar file yang tidak boleh masuk GitHub (termasuk `.env.local`).
- `next.config.ts`, `tsconfig.json`, `eslint.config.mjs` — pengaturan alat.
- `package.json` — daftar paket yang dipakai.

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
