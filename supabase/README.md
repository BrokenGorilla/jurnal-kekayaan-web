# Database Supabase (Tahap 2)

Folder ini berisi semua SQL untuk database aplikasi. **Anda menempelkannya
sendiri** ke Supabase SQL Editor, tanpa alat tambahan.

> Nama menu di dashboard Supabase bisa berubah. Kalau berbeda dari yang
> tertulis di sini, cari menu yang paling mirip (*SQL Editor*).

## 1. Urutan menjalankan

Jalankan **berurutan**, satu file satu kali Run. Urutan penting karena file
berikutnya memakai hasil file sebelumnya.

| Urutan | File | Fungsinya |
| --- | --- | --- |
| 1 | `migrations/20261218000001_tabel_rumah_tangga.sql` | Membuat 4 tabel (belum ada pengamanan) |
| 2 | `migrations/20261218000002_keamanan_rls.sql` | Mengunci tabel: RLS, `GRANT`, policy |
| 3 | `migrations/20261218000003_fungsi_rpc.sql` | Fungsi aman: buat rumah tangga, kode undangan, gabung, contoh kantong |
| (cek) | `tests/uji_privasi.sql` | Uji otomatis 70 pemeriksaan (lihat `docs/UJI_PRIVASI.md`) |

Semua file **aman dijalankan ulang** (tidak merusak data yang sudah ada).

### Cara menjalankan satu file

1. Buka project Anda di <https://supabase.com/dashboard>.
2. Menu kiri: **SQL Editor** → **New query**.
3. Buka file di GitHub (atau di komputer), salin **seluruh** isinya, tempel
   ke editor.
4. Klik **Run**.

Yang akan Anda lihat:

- `Success. No rows returned` → **berhasil**. Itu hasil yang benar,
  karena file ini membuat struktur, bukan menampilkan data.
- Pesan `NOTICE ... does not exist, skipping` → **normal**: artinya
  "aturan lama belum ada, dilewati" (muncul saat pertama kali).
- Pesan merah (`ERROR ...`) → jangan lanjut ke file berikutnya. Baca
  pesannya; kalau tidak jelas, kirim pesan itu kepada saya.

> Supabase mungkin memperingatkan bahwa query mengandung operasi yang
> "destruktif" (karena ada `drop policy if exists`). Itu hanya untuk
> menimpa policy buatan kita sendiri saat dijalankan ulang. Aman.

## 2. Apa yang dibuat

```
rumah_tangga ──< anggota_rumah_tangga >── (pengguna: auth.users)
     │
     ├──< kode_undangan   (kode sekali pakai, 7 hari)
     └──< kantong         (limit bulanan; harian & mingguan dihitung otomatis)
```

- **`rumah_tangga`**: satu baris per rumah tangga.
- **`anggota_rumah_tangga`**: siapa ada di rumah tangga mana, dan perannya
  (`pembuat` atau `anggota`). Satu pengguna boleh punya banyak baris.
- **`kode_undangan`**: kode 16 karakter (0-9, A-F), `kedaluwarsa_pada`
  otomatis 7 hari setelah dibuat, `dipakai_pada` terisi saat dipakai.
- **`kantong`**: nama, `limit_bulanan` (Rupiah, bilangan bulat), `variabel`.
  `limit_harian` = bulanan ÷ 30 dan `limit_mingguan` = bulanan × 7 ÷ 30,
  **dihitung otomatis oleh database** untuk kantong variabel, dibulatkan ke
  Rupiah terdekat (mis. Hiburan Rp350.000 → harian Rp11.667, mingguan
  Rp81.667).

## 3. Cara kerja keamanan (ringkas)

Ada dua gembok. Keduanya harus terbuka agar sebuah permintaan lolos:

1. **`GRANT`** = boleh *mencoba* menyentuh tabel? Hanya role `authenticated`
   (pengguna yang sudah login). Role `anon` (pengunjung) **tidak diberi apa
   pun**. Project Anda tidak memberi akses API otomatis, jadi izin ini kita
   tulis satu per satu, sekecil mungkin.
2. **RLS (Row Level Security)** = *baris mana* yang boleh dilihat/diubah?
   Aturannya: hanya baris milik rumah tangga tempat Anda menjadi anggota.

Hal yang sengaja **tidak bisa** dilakukan langsung lewat tabel (hanya lewat
fungsi di migrasi 3, yang memeriksa semuanya di dalam database):

| Tindakan | Kenapa lewat fungsi |
| --- | --- |
| Membuat rumah tangga | Pembuat harus otomatis tercatat sebagai anggota, sekali jalan |
| Bergabung | Pengguna tidak boleh membaca tabel kode; fungsi yang memeriksa kode |
| Membuat kode undangan | Kode harus acak, 7 hari, hanya oleh pembuat, dan tidak boleh dibuat bila penuh |
| Contoh kantong | Semua-atau-tidak-sama-sekali, dan tidak menggandakan kalau terpencet dua kali |

Urutan pemeriksaan saat memakai kode (`gabung_dengan_kode`):
kode tidak ada/bentuk salah → **sudah dipakai** → **kedaluwarsa** → sudah
jadi anggota → **rumah tangga penuh (maks 4)** → baru boleh masuk. Kode yang
ditolak karena "sudah anggota" atau "penuh" **tidak hangus**.

Kunci `service_role` **tidak dipakai di mana pun**.

## 4. Memeriksa hasilnya sendiri

Jalankan di SQL Editor (hasilnya hanya menampilkan, tidak mengubah apa pun).

**a. Apakah RLS aktif di semua tabel?**

```sql
select tablename, rowsecurity as rls_aktif
from pg_tables where schemaname = 'public' order by tablename;
```

Harus ada 4 baris dan semuanya `rls_aktif = true`.

**b. Apakah pengunjung (`anon`) tertutup sepenuhnya?**

```sql
select t.tablename,
       has_table_privilege('anon', 'public.' || t.tablename, 'select') as anon_bisa_baca,
       has_table_privilege('authenticated', 'public.' || t.tablename, 'select') as login_bisa_baca
from pg_tables t where t.schemaname = 'public' order by 1;
```

Kolom `anon_bisa_baca` harus `false` di **semua** baris; `login_bisa_baca`
`true`.

**c. Daftar policy**

```sql
select tablename, policyname, cmd
from pg_policies where schemaname = 'public' order by tablename, policyname;
```

Harus ada 8 policy: 1 di `rumah_tangga`, 1 di `anggota_rumah_tangga`,
2 di `kode_undangan`, 4 di `kantong`.

**d. Siapa boleh menjalankan fungsi?**

```sql
select p.proname as fungsi,
       has_function_privilege('anon', p.oid, 'execute') as anon_bisa_jalankan,
       has_function_privilege('authenticated', p.oid, 'execute') as login_bisa_jalankan
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' order by 1;
```

4 fungsi; `anon_bisa_jalankan` harus `false` semua.

## 5. Kalau perlu mengulang dari nol (HANYA untuk demo)

> ⚠️ **Perintah ini menghapus SEMUA data Tahap 2** (rumah tangga, anggota,
> kode, kantong). Jangan dijalankan kalau ada data yang ingin disimpan.
> Pengguna (akun login) **tidak** terhapus.

```sql
drop table if exists public.kantong, public.kode_undangan,
  public.anggota_rumah_tangga, public.rumah_tangga cascade;
drop function if exists public.buat_rumah_tangga(text);
drop function if exists public.buat_kode_undangan(uuid);
drop function if exists public.gabung_dengan_kode(text);
drop function if exists public.pakai_contoh_kantong(uuid);
drop schema if exists private cascade;
```

Lalu jalankan lagi migrasi 1, 2, 3 berurutan.

## 6. Kalau aplikasi bilang "Database belum siap"

- Pastikan migrasi 1, 2, 3 sudah dijalankan **berurutan** tanpa error.
- Kalau fungsi/tabel baru dibuat tetapi API belum mengenalinya (pesan
  seperti *"could not find the function ... in the schema cache"*), jalankan
  ini untuk memuat ulang daftar API (saya tidak sepenuhnya yakin ini
  diperlukan di setiap project; tidak berbahaya kalau dijalankan):

  ```sql
  notify pgrst, 'reload schema';
  ```
