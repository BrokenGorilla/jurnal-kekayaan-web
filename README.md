# Jurnal Kekayaan

Dasbor budget keluarga per kantong (**demo, memakai data karangan**).

Status: **Tahap 1** — kerangka aplikasi, daftar/masuk dengan email + kata sandi
(Supabase Auth), halaman utama placeholder, dan tombol keluar.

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

Di Tahap 1 **belum ada tabel** yang perlu dibuat.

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
├── lib/supabase/
│   ├── env.ts                Membaca URL & kunci Supabase (pesan error jelas bila kosong)
│   ├── server.ts             Menyambung ke Supabase dari sisi server
│   └── proxy.ts              Isi "satpam": segarkan login, arahkan tamu ke /masuk
├── app/
│   ├── layout.tsx            Kerangka semua halaman (header + lebar ala ponsel)
│   ├── globals.css           Warna dan gaya dasar
│   ├── page.tsx              Halaman utama (placeholder) + tombol Keluar
│   ├── masuk/page.tsx        Halaman Masuk
│   ├── daftar/page.tsx       Halaman Daftar
│   └── auth/
│       ├── actions.ts        Logika daftar, masuk, keluar (jalan di server)
│       └── callback/route.ts Menerima klik tautan konfirmasi dari email
└── components/
    ├── Header.tsx            Header + label "Mode demo: pakai data karangan"
    └── AuthForm.tsx          Formulir yang dipakai halaman Masuk dan Daftar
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

---

## 6. Catatan untuk tahap berikutnya (database)

Project Supabase ini **mengaktifkan RLS otomatis** pada tabel baru, tetapi
**tidak memberi akses API otomatis**. Artinya, setiap tabel yang dibuat lewat
SQL harus punya **dua hal** sekaligus:

1. **`GRANT` eksplisit** — izin tingkat dasar agar API boleh menyentuh tabel.
2. **Policy RLS yang jelas** — aturan baris mana yang boleh dilihat/diubah.

Tanpa `GRANT`, API menolak akses walau policy sudah benar. Tanpa policy, tabel
yang RLS-nya aktif terlihat kosong. Contoh bentuk yang akan kita pakai
(**hanya contoh, belum dijalankan; tabel sungguhan dibuat di Tahap 2**):

```sql
create table public.contoh_kantong (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid()
    references auth.users (id) on delete cascade,
  nama text not null
);

alter table public.contoh_kantong enable row level security; -- aman diulang

-- Izin dasar: hanya pengguna yang sudah login (bukan "anon").
grant select, insert, update, delete on public.contoh_kantong to authenticated;

-- Aturan baris: pengguna hanya boleh menyentuh baris miliknya sendiri.
create policy "kantong: pemilik boleh lihat"
  on public.contoh_kantong for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "kantong: pemilik boleh tambah"
  on public.contoh_kantong for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "kantong: pemilik boleh ubah"
  on public.contoh_kantong for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "kantong: pemilik boleh hapus"
  on public.contoh_kantong for delete to authenticated
  using ((select auth.uid()) = user_id);
```
