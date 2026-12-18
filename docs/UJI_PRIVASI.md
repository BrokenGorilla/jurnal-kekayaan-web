# Uji privasi Tahap 2

Tujuan: membuktikan bahwa

1. **dua akun di dua rumah tangga berbeda tidak bisa saling melihat data**, dan
2. **kode undangan yang sudah dipakai, kedaluwarsa, atau penuh ditolak**.

Ada tiga bagian. Lakukan **A (otomatis)** dulu; **B (manual)** dan **C
(pengunjung)** melengkapinya dengan mata kepala sendiri.

| Bagian | Waktu | Yang dibuktikan |
| --- | --- | --- |
| A. Uji otomatis (SQL) | ±2 menit | Seluruh aturan di level database, termasuk "penuh" |
| B. Uji manual dua akun | ±15 menit | Aturan yang sama, lewat aplikasi sungguhan |
| C. Uji pengunjung | ±2 menit | Orang tanpa login tidak bisa membaca apa pun |

---

## A. Uji otomatis (SQL)

Syarat: migrasi 1, 2, 3 sudah dijalankan (lihat `supabase/README.md`).

1. Supabase → **SQL Editor** → **New query**.
2. Tempel seluruh isi `supabase/tests/uji_privasi.sql` → **Run**.
3. Hasilnya muncul sebagai **pesan error** (ini disengaja, supaya semua data
   uji dibatalkan dan database Anda tetap bersih). Baca baris pertamanya:

   - `SEMUA 70 UJI LULUS` → **lulus**.
   - `ADA n DARI 70 UJI GAGAL` → ada yang bermasalah. Cari baris yang
     diawali `[GAGAL]`; kirimkan kepada saya.

Skrip ini membuat 6 pengguna palsu lalu "menyamar" sebagai tiap pengguna.
Setelah selesai semuanya dibatalkan; tidak ada pengguna palsu tersisa.

Isi uji, ringkas:

- A tidak bisa melihat, menambah, mengubah, menghapus, atau memindahkan
  kantong rumah tangga B; tidak bisa melihat anggotanya.
- A tidak bisa melihat kode undangan B dan tidak bisa membuat kode untuk B.
- Orang luar tidak melihat satu baris pun di keempat tabel.
- Kode yang **sudah dipakai**, **kedaluwarsa**, **tidak ada**, atau milik
  rumah tangga yang **penuh (4 anggota)** ditolak; kode yang ditolak karena
  penuh tidak hangus.
- Pengunjung tanpa login (`anon`) ditolak membaca tabel dan menjalankan fungsi.
- Satu pengguna bisa berada di dua rumah tangga, tetapi tetap tidak melihat
  rumah tangga ketiga.

> Catatan kejujuran: saya menjalankan skrip ini di Postgres 16 yang saya
> pasang sendiri dengan tiruan `auth` Supabase (bukan di project Supabase
> Anda). Jadi hasil di project Anda adalah pembuktian yang sesungguhnya.

---

## B. Uji manual dengan dua akun

### Persiapan

- **Dua akun** dengan email berbeda: **Akun A** dan **Akun B**. Boleh email
  asli yang berbeda. (Banyak penyedia email menerima alamat bertambahan
  seperti `namaanda+b@gmail.com` yang tetap masuk ke kotak yang sama; coba
  saja, tetapi tidak semua penyedia mendukungnya.)
- **Dua browser berbeda** (atau satu browser biasa + satu jendela
  incognito/privat), supaya A dan B bisa masuk **bersamaan**.
- Agar tidak repot menunggu email konfirmasi, di Supabase boleh matikan
  *Confirm email* **sementara** untuk uji ini (lihat README bagian 2).
- Alamat aplikasi: `http://localhost:3000` atau alamat Vercel Anda.

### B1. Memisahkan dua rumah tangga

| # | Lakukan | Hasil yang benar |
| --- | --- | --- |
| 1 | Browser 1: daftar/masuk sebagai **A**. | Otomatis diarahkan ke halaman **Selamat datang** (pilih buat/gabung). |
| 2 | A: buat rumah tangga bernama `Keluarga A`. | Masuk Beranda `Keluarga A`, tertulis "Belum ada kantong". |
| 3 | A: klik **Pakai contoh kantong**. | Muncul 9 kantong; **Total limit bulanan Rp5.730.000**. Makan: harian Rp45.000, mingguan Rp315.000. |
| 4 | Browser 2: daftar/masuk sebagai **B**, buat rumah tangga `Keluarga B`, klik **Pakai contoh kantong**. | Beranda `Keluarga B` dengan 9 kantong. |
| 5 | B: **Kelola kantong** → ketuk `Sewa/kontrakan` → ubah nama jadi `Sewa B RAHASIA`, limit `999000` → **Simpan perubahan**. | "Perubahan disimpan." |
| 6 | **Salin alamat (URL) Beranda B**: ada bagian `?rt=` diikuti kode panjang. Itu *id rumah tangga B*. Catat. | — |
| 7 | A: segarkan Beranda. | `Sewa/kontrakan` tetap **Rp1.500.000**. Tulisan `Sewa B RAHASIA` **tidak ada di mana pun**. Tidak ada pemilih rumah tangga (A hanya punya satu). |
| 8 | A: di browser 1, ketik alamat `…/?rt=ID_RUMAH_TANGGA_B` (ganti dengan id langkah 6). | Tetap tampil **Keluarga A**. Bukan Keluarga B. |
| 9 | A: buka `…/kantong?rt=ID_B` dan `…/undang?rt=ID_B`. | Tetap menampilkan Keluarga A (bukan B). |
| 10 | A: ubah satu kantong milik A (mis. `Kesehatan` → `275000`). Lalu lihat Beranda B (browser 2, segarkan). | Di B, `Kesehatan` tetap **Rp250.000**: perubahan A tidak menyentuh B. |

**Lulus bila** semua kolom "Hasil yang benar" terjadi. Kalau pada langkah 7-9
Anda melihat data B di layar A, **hentikan dan beri tahu saya** (itu
kebocoran).

### B2. Kode undangan

| # | Lakukan | Hasil yang benar |
| --- | --- | --- |
| 1 | A: Beranda → **Undang anggota** → **Buat kode baru**. | Muncul kode `XXXX-XXXX-XXXX-XXXX`, "Berlaku sampai … WIB · sekali pakai". |
| 2 | B: Beranda → **Buat / gabung rumah tangga lain** → tempel kode di "Gabung dengan kode undangan" → **Gabung**. | Berhasil. B kini melihat **dua** tombol rumah tangga (`Keluarga B`, `Keluarga A`). Satu akun di dua rumah tangga. |
| 3 | B: ketuk `Keluarga A`. | B melihat kantong `Keluarga A` (termasuk perubahan A). Tombol **Undang anggota tidak ada** (B bukan pembuat Keluarga A). |
| 4 | B: buka `…/undang?rt=ID_KELUARGA_A`. | Pesan: "Hanya pembuat rumah tangga … yang bisa membuat kode undangan." |
| 5 | B: ulangi memakai **kode yang sama** (boleh dari akun B lagi, atau akun lain). | Ditolak: **"Kode ini sudah dipakai."** |
| 6 | A: **Undang anggota** → kode yang tadi **sudah tidak tampil** di daftar. Buat kode baru (kode #2). | Daftar hanya berisi kode yang belum terpakai. |
| 7 | Mengakalinya jadi **kedaluwarsa** (hanya untuk uji): Supabase → SQL Editor → jalankan perintah di bawah *tabel ini*, dengan kode #2 tanpa tanda hubung. Lalu B mencoba memakai kode #2 (atau akun lain). | Ditolak: **"Kode ini sudah kedaluwarsa."** |
| 8 | Ketik kode ngawur (mis. `1234-5678-90AB-CDEF` yang tidak pernah dibuat) atau tulisan `halo`. | Ditolak: **"Kode tidak ditemukan."** |

Perintah untuk langkah 7 (ganti `KODE2` dengan kode #2: huruf besar, **tanpa**
tanda hubung):

```sql
update public.kode_undangan
set kedaluwarsa_pada = now() - interval '1 minute'
where kode = 'KODE2';
```

(Perintah ini jalan sebagai admin di SQL Editor, jadi boleh. Itu hanya cara
mempercepat "7 hari berlalu".)

### B3. Rumah tangga penuh (maks 4 anggota)

Cara paling mudah dan paling lengkap: **bagian A** (uji otomatis) sudah
memeriksanya dengan 4 anggota lalu menolak anggota ke-5, termasuk
memastikan kodenya tidak hangus.

Kalau ingin mencobanya sendiri di aplikasi, Anda butuh **5 akun**
(A sebagai pembuat + 4 lainnya):

1. A: buat 4 kode berbeda (boleh, karena saat itu baru 1 anggota).
2. Tiga akun lain, masing-masing memakai satu kode → rumah tangga jadi 4 orang.
3. Akun kelima memakai kode keempat → **"Rumah tangga ini sudah penuh
   (maksimal 4 anggota)."**
4. A kembali ke **Undang anggota**: tombol buat kode diganti pesan
   "Rumah tangga sudah penuh".

---

## C. Uji pengunjung tanpa login

1. Buka alamat aplikasi di jendela baru **tanpa login**, ketik
   `…/kantong` atau `…/undang`. **Benar:** diarahkan ke halaman **Masuk**.
2. Uji langsung ke API database. Di Terminal komputer Anda, ganti dua nilai
   (alamat project dan kunci **anon/publishable** Anda; **bukan**
   `service_role`):

   ```bash
   curl "https://NAMA_PROJECT.supabase.co/rest/v1/kantong?select=*" -H "apikey: KUNCI_ANON_ANDA"
   ```

   **Benar:** muncul pesan galat berisi `permission denied for table kantong`
   (kode `42501`). Ulangi dengan `rumah_tangga`, `anggota_rumah_tangga`, dan
   `kode_undangan`.

   - Kalau hasilnya `[]` (kosong): masih aman (RLS yang menolak), tetapi
     artinya `GRANT` untuk `anon` terlalu longgar; jalankan lagi migrasi 2.
   - Kalau muncul **baris data**: **bahaya**, hentikan dan beri tahu saya.

   (Bentuk pesan persisnya bisa berbeda antarversi Supabase; yang penting
   tidak ada data yang keluar.)

---

## Ringkasan lulus / gagal

| Pemeriksaan | Lulus bila |
| --- | --- |
| A. Uji otomatis | `SEMUA 70 UJI LULUS` |
| B1 langkah 7-10 | Tidak pernah terlihat data rumah tangga lain |
| B2 langkah 5 | "Kode ini sudah dipakai" |
| B2 langkah 7 | "Kode ini sudah kedaluwarsa" |
| B3 / A | "Rumah tangga ini sudah penuh" |
| C | Tanpa login: diarahkan ke Masuk; API menolak membaca |
