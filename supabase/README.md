# Database Supabase (Tahap 2-3)

Folder ini berisi semua SQL untuk database aplikasi. **Anda menempelkannya
sendiri** ke Supabase SQL Editor, tanpa alat tambahan.

> Nama menu di dashboard Supabase bisa berubah. Kalau berbeda dari yang
> tertulis di sini, cari menu yang paling mirip (*SQL Editor*).

## 1. Urutan menjalankan

Jalankan **berurutan**, satu file satu kali Run. Urutan penting karena file
berikutnya memakai hasil file sebelumnya.

### Urutan lengkap untuk database yang sudah berisi Tahap 2 (migrasi 1-5 sudah jalan)

Lakukan **a sampai e, berurutan**, masing-masing di *SQL Editor → New query →
Run*. Jangan melompat, dan berhenti bila ada langkah yang hasilnya tidak
sesuai.

| Langkah | Apa yang dijalankan | Hasil yang benar |
| --- | --- | --- |
| **a** | **Query pengecekan** (di bawah tabel ini): mencari akun yang masih di lebih dari satu rumah tangga. Hanya menampilkan, tidak mengubah apa pun. | `Success. No rows returned` (tidak ada baris). Kalau ada baris, **berhenti**: rapikan dulu dengan panduan "Jika migrasi 6 gagal" di `docs/UJI_PRIVASI.md`, lalu ulangi langkah a. |
| **b** | `migrations/20261218000006_satu_rumah_tangga.sql` (migrasi **6**) | `Success. No rows returned`. Bila masih ada akun dobel, file ini berhenti dengan pesan "MIGRASI 6 DIBATALKAN" dan **membatalkan semuanya** (dibungkus `begin; ... commit;`, jadi tidak ada yang berubah setengah jalan). |
| **c** | `migrations/20261218000007_tabel_transaksi.sql` (migrasi **7**) | `Success. No rows returned` |
| **d** | `migrations/20261218000008_ringkasan_kantong.sql` (migrasi **8**) | `Success. No rows returned` |
| **d2** | `migrations/20261218000009_laporan_harian.sql` (migrasi **9**) | `Success. No rows returned` |
| **d3** | `migrations/20261218000011_transaksi_pribadi.sql` (migrasi **11**; nomor 10 sengaja dikosongkan). Menyiapkan kolom `pribadi` di database, **belum dipakai aplikasi** (lihat bagian "Transaksi pribadi: disiapkan, belum dipakai" di bawah). | `Success. No rows returned` |
| **d4** | `migrations/20261218000012_kunci_transaksi_pribadi.sql` (migrasi **12**). Menutup celah `pribadi = true` lewat pemanggilan API langsung: saklar `private.pribadi_diizinkan()` (selalu `false`) dicek oleh penjaga kolom transaksi. Tidak mengubah data. | `Success. No rows returned` |
| **d5** | `migrations/20261218000013_ikon_kantong.sql` (migrasi **13**). Menambah kolom `kantong.ikon` (kosong = otomatis dari nama) dengan constraint daftar 10 ikon. Tidak mengubah data. | `Success. No rows returned` |
| **d6** | `migrations/20261222000014_fondasi_impor.sql` (migrasi **14**). Menambah tabel `sumber_email`, `aturan_kata_kunci`, `transaksi_masuk` (kotak masuk impor), kolom `transaksi.kunci_impor`, dan fungsi `impor_transaksi` serta `kategorikan_masuk`. Belum ada kode Google; ini hanya fondasinya. Tidak mengubah data lama. | `Success. No rows returned` |
| **e** | `tests/uji_privasi.sql` (uji otomatis) | Pesan error **yang disengaja** (supaya data uji dibatalkan) yang baris pertamanya `SEMUA 501 UJI LULUS`. Angka 501 (uji ini membutuhkan migrasi 11, 12, 13, dan 14) adalah jumlah uji pada versi ini dan bisa bertambah di versi berikutnya; yang penting kalimatnya `SEMUA n UJI LULUS`, bukan `ADA n DARI m UJI GAGAL`. |

Query pengecekan untuk langkah **a** (hanya membaca):

```sql
select u.email, rt.nama as rumah_tangga, a.peran, a.bergabung_pada
from public.anggota_rumah_tangga a
join auth.users u on u.id = a.user_id
join public.rumah_tangga rt on rt.id = a.rumah_tangga_id
where a.user_id in (
  select user_id from public.anggota_rumah_tangga
  group by user_id having count(*) > 1
)
order by u.email, a.bergabung_pada;
```

> Kalau di SQL Editor muncul pesan **"current transaction is aborted"**
> setelah sebuah galat pada migrasi 6, ketik `rollback;` dan jalankan.
> Itu hanya membersihkan transaksi yang sudah dibatalkan.

Tabel di bawah ini adalah daftar semua file dari awal (untuk database baru
yang kosong, jalankan 1 sampai 9 dan 11 lalu uji).

| Urutan | File | Fungsinya |
| --- | --- | --- |
| 1 | `migrations/20261218000001_tabel_rumah_tangga.sql` | Membuat 4 tabel dan langsung menyalakan RLS (terkunci sampai migrasi 2) |
| 2 | `migrations/20261218000002_keamanan_rls.sql` | Mengunci tabel: RLS, `GRANT`, policy |
| 3 | `migrations/20261218000003_fungsi_rpc.sql` | Fungsi aman: buat rumah tangga, kode undangan, gabung, contoh kantong |
| 4 | `migrations/20261218000004_batas_dan_perkuatan.sql` | Batas jumlah, anti tebak-kode, tolak akun anonim, nama aman, `gabung_dengan_kode` versi baru |
| 5 | `migrations/20261218000005_kelola_anggota.sql` | Lihat daftar anggota, keluarkan anggota, pembuat baru otomatis |
| 6 | `migrations/20261218000006_satu_rumah_tangga.sql` | Satu pengguna hanya boleh di satu rumah tangga (memeriksa data lama dulu; **gagal dengan pesan jelas** kalau ada yang dobel) |
| 7 | `migrations/20261218000007_tabel_transaksi.sql` | Tabel `transaksi` + RLS + `GRANT` + penjaga kolom + batas 1.000 per rumah tangga + fungsi `daftar_pencatat` |
| 8 | `migrations/20261218000008_ringkasan_kantong.sql` | Fungsi `ringkasan_kantong`: pemakaian harian/mingguan/bulanan per kantong, dihitung dengan jam **WIB** (bukan jam server) |
| 9 | `migrations/20261218000009_laporan_harian.sql` | Fungsi `laporan_harian`: total pengeluaran per hari per kantong untuk halaman Laporan. Bukan `SECURITY DEFINER` (RLS tetap berlaku), hanya angka, rentang maks. 400 hari |
| 11 | `migrations/20261218000011_transaksi_pribadi.sql` | Kolom `transaksi.pribadi` dan fungsi pendukungnya, **disiapkan di database tetapi belum dipakai aplikasi** (lihat bagian di bawah tabel ini) |
| 12 | `migrations/20261218000012_kunci_transaksi_pribadi.sql` | Saklar `private.pribadi_diizinkan()` (selalu `false`) dan penjaga kolom transaksi versi baru: `pribadi = true` ditolak (`pribadi_nonaktif`) |
| 13 | `migrations/20261218000013_ikon_kantong.sql` | Kolom `kantong.ikon` (NULL = otomatis dari nama) dengan constraint `kantong_ikon_valid` (10 kunci ikon) dan izin kolom untuk pengguna login |
| 14 | `migrations/20261222000014_fondasi_impor.sql` | Fondasi impor: `sumber_email` (maks 20/rumah tangga), `aturan_kata_kunci` (maks 100), `transaksi_masuk` (kotak masuk, maks 300), `transaksi.kunci_impor` (sidik jari anti-dobel), `impor_transaksi()` (maks 200 baris/panggilan, semua-atau-tidak-sama-sekali) dan `kategorikan_masuk()`. Semua anggota rumah tangga melihat dan mengurusnya; pengguna tidak bisa menulis ke kotak masuk langsung lewat tabel |
| (cek) | `tests/uji_privasi.sql` | Uji otomatis 501 pemeriksaan (lihat `docs/UJI_PRIVASI.md`) |

### Transaksi pribadi: disiapkan di database, belum dipakai aplikasi

Migrasi 11 menambahkan kolom `pribadi` pada tabel `transaksi` dan beberapa
fungsi pendukung. **Aplikasi belum memakainya.** Keputusan produk saat ini:
**semua transaksi rumah tangga adalah transaksi bersama dan terlihat oleh
semua anggota rumah tangga itu.** Aplikasi tidak punya tombol atau kotak
"pribadi", tidak pernah mengirim kolom `pribadi`, dan tidak menampilkan
tanda apa pun untuknya. Setiap transaksi baru otomatis `pribadi = false`.

Yang ada di database (dan sudah diuji di `tests/uji_privasi.sql`, bagian 10):

- kolom `pribadi` (bawaan `false`); bila `true`, hanya pencatatnya yang
  melihat, mengubah, atau menghapus barisnya (policy lihat/ubah/hapus);
- fungsi `laporan_pribadi_lain`, `ringkasan_pribadi_lain`, dan fungsi inti
  `private.jumlah_pribadi_lain` (satu-satunya yang `SECURITY DEFINER`), yang
  hanya mengembalikan tanggal dan jumlah pribadi anggota **lain**;
- pembersih yang menghapus transaksi pribadi anggota yang dikeluarkan atau
  yang akunnya dihapus.

Yang perlu Anda ketahui:

- **Aplikasi tidak memanggil fungsi-fungsi itu.** Halaman Beranda, Kantong,
  dan Laporan tetap memakai `ringkasan_kantong` dan `laporan_harian`.
- Izin kolom `pribadi` memang diberikan ke pengguna login, sehingga sebelum
  migrasi 12 seseorang yang memanggil API Supabase **langsung** bisa membuat
  transaksi `pribadi = true` (tersembunyi dari anggota lain, angkanya tidak
  ikut terhitung). **Migrasi 12 menutup celah itu** dengan saklar
  `private.pribadi_diizinkan()` yang selalu `false`: penjaga kolom menolak
  INSERT dengan `pribadi = true` dan UPDATE false -> true (galat
  `pribadi_nonaktif`). Saat fitur pribadi dibangun, satu migrasi baru cukup
  mengganti isi saklar itu menjadi `true`.
- Bila suatu hari fitur ini dipakai, layar perlu dibangun terlebih dulu.
  Rancangannya (angka pribadi anggota lain hanya ikut ke total, tanpa kantong)
  ada di komentar pembuka migrasi 11.

> **Sudah menjalankan migrasi 1-5?** Jalankan migrasi **6**, **7**, lalu **8**, sebelum
> memakai aplikasi Tahap 3. Kalau migrasi 6 berhenti dengan pesan
> "MIGRASI 6 DIBATALKAN", ada akun yang masih di lebih dari satu rumah tangga;
> ikuti bagian "Jika migrasi 6 gagal" di `docs/UJI_PRIVASI.md`.
>
> **Baru sampai migrasi 1-3?** Jalankan migrasi **4**, **5**, **6**, **7**, lalu **8** (boleh
> juga mengulang 1 dan 2; aman). **Jalankan semuanya SEBELUM memakai versi
> aplikasi terbaru**, karena aplikasi membaca bentuk jawaban baru dari
> `gabung_dengan_kode`. Migrasi 4 menghapus fungsi `gabung_dengan_kode` lama
> lalu membuat yang baru (jawabannya berupa status, bukan error), jadi selama
> beberapa detik fungsi itu tidak ada.

Semua file **aman dijalankan ulang** (tidak merusak data yang sudah ada),
asalkan diulang **berurutan**. Jangan menjalankan file 3 atau 4 sendirian
setelah migrasi 6: ia mengembalikan fungsi ke versi lama sampai migrasi 4, 5,
dan 6 dijalankan lagi.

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
     └──< kantong ──< transaksi   (pengeluaran: jumlah, catatan, tanggal, pencatat)
              (transaksi juga menyimpan rumah_tangga_id; database
               memastikan kantongnya milik rumah tangga yang sama)
```

- **`rumah_tangga`**: satu baris per rumah tangga.
- **`anggota_rumah_tangga`**: siapa ada di rumah tangga mana, dan perannya
  (`pembuat` atau `anggota`). Sejak migrasi 6, satu pengguna hanya boleh punya
  **satu** baris (dijaga indeks unik pada `user_id`).
- **`kode_undangan`**: kode 16 karakter (0-9, A-F), `kedaluwarsa_pada`
  otomatis 7 hari setelah dibuat, `dipakai_pada` terisi saat dipakai.
- **`kantong`**: nama, `limit_bulanan` (Rupiah, bilangan bulat), `variabel`.
  `limit_harian` = bulanan ÷ 30 dan `limit_mingguan` = bulanan × 7 ÷ 30,
  **dihitung otomatis oleh database** untuk kantong variabel, dibulatkan ke
  Rupiah terdekat (mis. Hiburan Rp350.000 → harian Rp11.667, mingguan
  Rp81.667).
- **`transaksi`** (migrasi 7): satu baris = satu pengeluaran.
  - `jumlah`: Rupiah bulat, **lebih dari 0 dan paling besar Rp1.000.000.000**.
  - `catatan`: boleh kosong, maksimal 100 karakter, **tanpa baris baru/tab dan
    karakter tak terlihat**.
  - `tanggal`: tidak boleh di masa depan menurut **WIB** (bukan jam server),
    dan tidak sebelum 1 Januari 2000.
  - `dicatat_oleh`: **diisi otomatis** dari pengguna yang login; tidak bisa
    diisi, dipalsukan, atau diubah (izin kolom + trigger). Kalau akun
    pencatat dihapus, transaksi tetap ada dan kolom ini jadi kosong.
  - `kantong_id` + `rumah_tangga_id`: dihubungkan dengan **kunci gabungan**
    ke kantong, sehingga transaksi tidak mungkin menunjuk kantong rumah
    tangga lain. **Menghapus kantong ikut menghapus transaksinya.**
  - Batas **1.000 transaksi per rumah tangga** (penjelasan angka ada di
    komentar migrasi 7).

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
| Melihat daftar anggota | Email ada di tabel `auth.users` yang tidak boleh dibaca langsung; fungsi hanya memberikannya ke pembuat rumah tangga |
| Nama pencatat transaksi | `daftar_pencatat`: hanya bagian email sebelum "@", hanya untuk anggota rumah tangga yang sama dengan pemanggil |
| Mengeluarkan anggota | Hanya pembuat; tidak bisa mengeluarkan diri sendiri |
| Ringkasan pemakaian kantong | `ringkasan_kantong` (migrasi 8): menghitung "hari ini / minggu ini / bulan ini" dengan jam WIB di satu tempat saja. Fungsinya **bukan** `SECURITY DEFINER`: ia berjalan dengan hak pemanggil, jadi RLS tetap berlaku, ditambah pemeriksaan keanggotaan di awal fungsi |
| Laporan harian | `laporan_harian` (migrasi 9): hanya mengembalikan angka (tanggal, kantong, jumlah, banyak transaksi), tanpa catatan atau pencatat. Berjalan dengan hak pemanggil, jadi RLS tetap berlaku. Sejak migrasi 11 itu berarti baris `pribadi` milik orang lain tidak ikut terhitung; karena aplikasi tidak membuat transaksi pribadi, dalam pemakaian normal semua baris tetap terhitung |

### Batas-batas (migrasi 4), supaya satu akun nakal tidak bisa membanjiri database

| Hal | Batas | Kata kunci galat |
| --- | --- | --- |
| Kode undangan aktif (belum dipakai, belum kedaluwarsa) per rumah tangga | 5 | `terlalu_banyak_kode` |
| Kantong per rumah tangga | 50 | `batas_kantong` |
| Transaksi per rumah tangga (migrasi 7) | 1.000 | `batas_transaksi` |
| Kode salah per pengguna | 10 dalam 15 menit; setelahnya ditolak sementara, **bahkan untuk kode yang benar** | `terlalu_banyak_percobaan` |

Kode ditebak 64-bit saja sudah sangat sulit ditebak; batas 10 percobaan
membuat menebak secara praktis mustahil. Catatan percobaan gagal disimpan di
tabel `private.percobaan_gabung` (tidak bisa dibaca pengguna mana pun lewat
API) dan baris yang lebih dari 1 hari dihapus otomatis.

Akun **anonim** (fitur "Anonymous sign-ins" Supabase) ditolak oleh semua fungsi
di atas. Nama rumah tangga/kantong juga menolak karakter tak terlihat
(karakter kontrol, penyusun arah tulisan, spasi lebar nol).

Kalau pembuat rumah tangga menghapus akunnya, anggota paling lama yang tersisa
otomatis diangkat jadi pembuat (agar rumah tangga tidak "yatim").

Urutan pemeriksaan saat memakai kode (`gabung_dengan_kode`):
terlalu banyak percobaan salah → kode tidak ada/bentuk salah → **sudah
dipakai** → **kedaluwarsa** → sudah anggota rumah tangga ini (`sudah_anggota`)
→ sudah anggota rumah tangga LAIN (`sudah_punya_rumah_tangga`, migrasi 6) →
**rumah tangga penuh (maks 4)** → baru boleh masuk. Kode yang ditolak karena
"sudah anggota", "sudah punya rumah tangga" atau "penuh" **tidak hangus**. Fungsi ini menjawab dengan satu baris berisi
`hasil` (`ok` atau alasan penolakan) dan `id_rumah_tangga`.

Kunci `service_role` **tidak dipakai di mana pun**.

## 4. Memeriksa hasilnya sendiri

Jalankan di SQL Editor (hasilnya hanya menampilkan, tidak mengubah apa pun).

**a. Apakah RLS aktif di semua tabel?**

```sql
select tablename, rowsecurity as rls_aktif
from pg_tables where schemaname = 'public' order by tablename;
```

Harus ada 5 baris (termasuk `transaksi`) dan semuanya `rls_aktif = true`.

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

Harus ada 12 policy: 1 di `rumah_tangga`, 1 di `anggota_rumah_tangga`,
2 di `kode_undangan`, 4 di `kantong`, 4 di `transaksi`. (Tabel `private.percobaan_gabung`
sengaja tanpa policy dan tanpa `GRANT`: tertutup untuk semua pengguna API.)

**d. Siapa boleh menjalankan fungsi?**

```sql
select p.proname as fungsi,
       has_function_privilege('anon', p.oid, 'execute') as anon_bisa_jalankan,
       has_function_privilege('authenticated', p.oid, 'execute') as login_bisa_jalankan
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' order by 1;
```

8 fungsi (`buat_rumah_tangga`, `buat_kode_undangan`, `gabung_dengan_kode`,
`pakai_contoh_kantong`, `daftar_anggota`, `keluarkan_anggota`,
`daftar_pencatat`, `ringkasan_kantong`);
`anon_bisa_jalankan` harus `false` semua.

**e. Apakah skema `private` tidak terbuka ke API?** Di dashboard:
*Project Settings → API (atau Data API) → Exposed schemas*. Isinya cukup
`public`. Skema `private` **tidak boleh** ada di daftar itu. (Saya tidak bisa
memeriksa pengaturan dashboard Anda; tolong cek sendiri.)

## 5. Kalau perlu mengulang dari nol (HANYA untuk demo)

> ⚠️ **Perintah ini menghapus SEMUA data aplikasi** (rumah tangga, anggota,
> kode, kantong, transaksi). Jangan dijalankan kalau ada data yang ingin disimpan.
> Pengguna (akun login) **tidak** terhapus.

```sql
drop table if exists public.transaksi, public.kantong, public.kode_undangan,
  public.anggota_rumah_tangga, public.rumah_tangga cascade;
drop function if exists public.buat_rumah_tangga(text);
drop function if exists public.buat_kode_undangan(uuid);
drop function if exists public.gabung_dengan_kode(text);
drop function if exists public.pakai_contoh_kantong(uuid);
drop function if exists public.daftar_anggota(uuid);
drop function if exists public.keluarkan_anggota(uuid, uuid);
drop function if exists public.daftar_pencatat(uuid);
drop function if exists public.ringkasan_kantong(uuid);
drop schema if exists private cascade;
```

Lalu jalankan lagi migrasi 1 sampai 9, lalu 11, berurutan.

## 6. Kalau aplikasi bilang "Database belum siap"

- Pastikan migrasi 1 sampai 9 dan 11 sudah dijalankan **berurutan** tanpa error.
- Kalau fungsi/tabel baru dibuat tetapi API belum mengenalinya (pesan
  seperti *"could not find the function ... in the schema cache"*), jalankan
  ini untuk memuat ulang daftar API (saya tidak sepenuhnya yakin ini
  diperlukan di setiap project; tidak berbahaya kalau dijalankan):

  ```sql
  notify pgrst, 'reload schema';
  ```
