# Uji privasi (Tahap 2 dan 3)

Tujuan: membuktikan bahwa

1. **dua akun di dua rumah tangga berbeda tidak bisa saling melihat data**,
2. **kode undangan yang sudah dipakai, kedaluwarsa, atau penuh ditolak**, dan
3. **satu akun hanya bisa berada di satu rumah tangga** (sejak migrasi 6).

Ada tiga bagian. Lakukan **A (otomatis)** dulu; **B (manual)** dan **C
(pengunjung)** melengkapinya dengan mata kepala sendiri.

| Bagian | Waktu | Yang dibuktikan |
| --- | --- | --- |
| A. Uji otomatis (SQL) | ±2 menit | Seluruh aturan di level database, termasuk "penuh" |
| B. Uji manual dua akun | ±15 menit | Aturan yang sama, lewat aplikasi sungguhan |
| C. Uji pengunjung | ±2 menit | Orang tanpa login tidak bisa membaca apa pun |

---

## A. Uji otomatis (SQL)

Syarat: migrasi 1 sampai 9 dan 11 sudah dijalankan (lihat `supabase/README.md`).

1. Supabase → **SQL Editor** → **New query**.
2. Tempel seluruh isi `supabase/tests/uji_privasi.sql` → **Run**.
3. Hasilnya muncul sebagai **pesan error** (ini disengaja, supaya semua data
   uji dibatalkan dan database Anda tetap bersih). Baca baris pertamanya:

   - `SEMUA 377 UJI LULUS` → **lulus**.
   - `ADA n DARI 377 UJI GAGAL` → ada yang bermasalah. Cari baris yang
     diawali `[GAGAL]`; kirimkan kepada saya.

Skrip ini membuat 7 pengguna palsu (baris sementara di `auth.users`) lalu
"menyamar" sebagai tiap pengguna. Setelah selesai semuanya dibatalkan; tidak
ada pengguna palsu tersisa. **Jalankan hanya di project Anda sendiri**, dan
sebaiknya bukan saat ada orang lain sedang mendaftar (tabel pengguna
disentuh sebentar sebelum dibatalkan).

Isi uji, ringkas:

- A tidak bisa melihat, menambah, mengubah, menghapus, atau memindahkan
  kantong rumah tangga B; tidak bisa melihat anggotanya.
- A tidak bisa melihat kode undangan B dan tidak bisa membuat kode untuk B.
- Orang luar tidak melihat satu baris pun di keempat tabel.
- Kode yang **sudah dipakai**, **kedaluwarsa**, **tidak ada**, atau milik
  rumah tangga yang **penuh (4 anggota)** ditolak; kode yang ditolak karena
  penuh tidak hangus.
- Pengunjung tanpa login (`anon`) ditolak membaca tabel dan menjalankan fungsi.
- (Migrasi 6) Satu pengguna hanya boleh di satu rumah tangga: yang sudah punya
  rumah tangga ditolak membuat yang baru dan ditolak memakai kode rumah tangga
  lain (`sudah_punya_rumah_tangga`, kode tidak hangus); indeks unik terpasang;
  anggota yang dikeluarkan boleh membuat atau bergabung lagi.
- (Migrasi 7) Transaksi: rumah tangga lain tidak bisa melihat, mengubah, atau
  menghapus; tidak bisa menambah transaksi ke rumah tangga/kantong rumah tangga
  lain; `dicatat_oleh` tidak bisa dipalsukan atau diubah (dua lapis: izin kolom
  dan trigger); `rumah_tangga_id` tidak bisa diubah; anggota yang dikeluarkan
  dan `anon` ditolak; jumlah ≤ 0 atau > Rp1 miliar, tanggal masa depan (WIB),
  dan catatan tak valid ditolak (baris baru, tab, karakter tak terlihat, serta
  U+2028, U+2029, U+061C, U+00AD, U+3164, baik saat menambah maupun mengubah); batas 1.000 transaksi per rumah tangga
  berlaku (termasuk saat menambah banyak sekaligus); menghapus kantong ikut
  menghapus transaksinya; `daftar_pencatat` hanya untuk anggota dan hanya
  memberi bagian email sebelum "@"; tabel `auth.users` tetap tertutup.
- (Migrasi 8) Ringkasan pemakaian dan zona waktu WIB: harian/mingguan/bulanan
  dihitung dengan jam Jakarta (bukan UTC); transaksi tepat sebelum dan sesudah
  tengah malam WIB jatuh ke hari yang benar (16.59.59 UTC vs 17.00.00 UTC);
  minggu dimulai **Senin**, termasuk minggu yang melintasi pergantian bulan dan
  tahun; tanggal masa depan tidak ikut dihitung; orang luar, `anon`, akun anonim,
  dan anggota yang dikeluarkan ditolak; fungsi ringkasan **bukan** `SECURITY
  DEFINER` dan hanya ada dua fungsi ringkasan.
- (Migrasi 4-5) Batas: 50 kantong, 5 kode
  aktif; orang luar tidak bisa mengetahui jumlah kantong rumah tangga lain.
- (Migrasi 4) Akun anonim ditolak; nama dengan karakter tak terlihat ditolak.
- (Migrasi 4) Percobaan kode salah ke-11 dalam 15 menit ditolak, bahkan untuk
  kode yang benar, dan tidak mengganggu pengguna lain; tabel catatan
  percobaan tidak bisa dibaca pengguna maupun pengunjung.
- (Migrasi 5) Hanya pembuat yang bisa melihat daftar anggota dan mengeluarkan
  anggota; anggota yang dikeluarkan langsung kehilangan semua akses; kalau
  pembuat dihapus, anggota tertua diangkat jadi pembuat.

> Catatan kejujuran: saya menjalankan skrip ini di Postgres 16 yang saya
> pasang sendiri dengan tiruan `auth` Supabase (bukan di project Supabase
> Anda). Jadi hasil di project Anda adalah pembuktian yang sesungguhnya.

---

## B. Uji manual (tiga akun)

### Persiapan

- **Tiga akun** dengan email berbeda, kita sebut **A**, **B**, dan **C**:
  - **A** = pembuat rumah tangga `Keluarga A`.
  - **B** = akan bergabung ke `Keluarga A` (jadi A dan B **satu rumah tangga**).
  - **C** = punya rumah tangga sendiri, `Keluarga C` (**rumah tangga lain**).
  Banyak penyedia email menerima alamat bertambahan seperti
  `namaanda+b@gmail.com` yang tetap masuk ke kotak yang sama; coba saja,
  tetapi tidak semua penyedia mendukungnya.
- **Browser berbeda** (atau browser biasa + jendela incognito/privat), supaya
  beberapa akun bisa masuk **bersamaan**.
- Agar tidak repot menunggu email konfirmasi, di Supabase boleh matikan
  *Confirm email* **sementara** untuk uji ini (lihat README bagian 2).
- Alamat aplikasi: `http://localhost:3000` atau alamat Vercel Anda.

### B1. Memisahkan dua rumah tangga

| # | Lakukan | Hasil yang benar |
| --- | --- | --- |
| 1 | Browser 1: daftar/masuk sebagai **A**. | Otomatis diarahkan ke halaman **Selamat datang** (pilih buat/gabung). |
| 2 | A: buat rumah tangga bernama `Keluarga A`. | Masuk Beranda `Keluarga A`, tertulis "Belum ada kantong". |
| 3 | A: klik **Pakai contoh kantong**. | Muncul 9 kantong; **Total limit bulanan Rp5.730.000**. Makan: harian Rp45.000, mingguan Rp315.000. |
| 4 | Browser 2: daftar/masuk sebagai **C**, buat rumah tangga `Keluarga C`, klik **Pakai contoh kantong**. | Beranda `Keluarga C` dengan 9 kantong. |
| 5 | C: **Kelola kantong** → ketuk `Sewa/kontrakan` → ubah nama jadi `Sewa C RAHASIA`, limit `999000` → **Simpan perubahan**. | "Perubahan disimpan." |
| 6 | **Salin alamat (URL) Beranda C**: ada bagian `?rt=` diikuti kode panjang. Itu *id rumah tangga C*. Catat. | — |
| 7 | A: segarkan Beranda. | `Sewa/kontrakan` tetap **Rp1.500.000**. Tulisan `Sewa C RAHASIA` **tidak ada di mana pun**. |
| 8 | A: ketik alamat `…/?rt=ID_RUMAH_TANGGA_C` (ganti dengan id langkah 6). | Tetap tampil **Keluarga A**. Bukan Keluarga C. |
| 9 | A: buka `…/kantong?rt=ID_C` dan `…/undang?rt=ID_C`. | Tetap menampilkan Keluarga A (bukan C). |
| 10 | A: ubah satu kantong milik A (mis. `Kesehatan` → `275000`). Lalu lihat Beranda C (browser 2, segarkan). | Di C, `Kesehatan` tetap **Rp250.000**: perubahan A tidak menyentuh C. |

**Lulus bila** semua kolom "Hasil yang benar" terjadi. Kalau pada langkah 7-9
Anda melihat data C di layar A, **hentikan dan beri tahu saya** (itu
kebocoran).

### B2. Kode undangan dan "satu akun, satu rumah tangga"

| # | Lakukan | Hasil yang benar |
| --- | --- | --- |
| 1 | A: Beranda → **Undang anggota** → **Buat kode baru**. | Muncul kode `XXXX-XXXX-XXXX-XXXX`, "Berlaku sampai … WIB · sekali pakai". |
| 2 | Browser 3 (atau keluar dulu dari browser lain): daftar/masuk sebagai **B**. Di halaman **Selamat datang**, tempel kode di "Gabung dengan kode undangan" → **Gabung**. | Berhasil. B masuk Beranda `Keluarga A`. |
| 3 | B: lihat Beranda. | B melihat kantong `Keluarga A` (termasuk perubahan A). Tombol **Undang anggota tidak ada** (B bukan pembuat). **Tidak ada** tombol "Buat / gabung rumah tangga lain". |
| 4 | B: buka `…/undang`. | Pesan: "Hanya pembuat rumah tangga … yang bisa membuat kode undangan." |
| 5 | B: buka `…/mulai`. | Pesan "Anda sudah punya rumah tangga … Satu akun hanya boleh berada di satu rumah tangga." **Tidak ada** formulir buat/gabung. |
| 6 | A: **Undang anggota** → kode yang tadi **sudah tidak tampil** di daftar. Buat kode baru (kode #2). | Daftar hanya berisi kode yang belum terpakai. |
| 7 | (Tidak bisa dicoba lewat layar, karena formulirnya disembunyikan.) Bagian A sudah menguji: **pengguna yang sudah punya rumah tangga memakai kode rumah tangga lain** dijawab `sudah_punya_rumah_tangga` dan kodenya **tidak hangus**. | (otomatis) |

Langkah berikut butuh **akun D baru yang belum punya rumah tangga** (opsional;
bagian A sudah menguji semuanya):

| # | Lakukan | Hasil yang benar |
| --- | --- | --- |
| 8 | D: pakai **kode yang sudah dipakai B** (kode #1). | Ditolak: **"Kode ini sudah dipakai."** |
| 9 | Mengakalinya jadi **kedaluwarsa** (hanya untuk uji): Supabase → SQL Editor → jalankan perintah di bawah *tabel ini*, dengan kode #2 tanpa tanda hubung. Lalu D memakai kode #2. | Ditolak: **"Kode ini sudah kedaluwarsa."** |
| 10 | D: ketik kode ngawur (mis. `1234-5678-90AB-CDEF`) atau tulisan `halo`. | Ditolak: **"Kode tidak ditemukan."** |

Perintah untuk langkah 9 (ganti `KODE2` dengan kode #2: huruf besar, **tanpa**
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
(A sebagai pembuat + 4 lainnya, semuanya belum punya rumah tangga):

1. A: buat 4 kode berbeda (boleh, karena saat itu baru 1 anggota).
2. Tiga akun lain, masing-masing memakai satu kode → rumah tangga jadi 4 orang.
3. Akun kelima memakai kode keempat → **"Rumah tangga ini sudah penuh
   (maksimal 4 anggota)."**
4. A kembali ke **Undang anggota**: tombol buat kode diganti pesan
   "Rumah tangga sudah penuh".

### B4. Mengeluarkan anggota dan batas percobaan kode (migrasi 4-6)

1. Akun A (pembuat) buka **Undang anggota**: ada bagian **Anggota rumah
   tangga** berisi email semua anggota. Anggota biasa (B) yang membuka
   halaman itu hanya melihat pesan "Hanya pembuat…".
2. A: buka "Keluarkan dari rumah tangga" di kartu B → **Ya, keluarkan**.
   B hilang dari daftar. **Benar:** B muat ulang aplikasi → diarahkan ke
   halaman **Selamat datang** (B tidak lagi melihat `Keluarga A`). Kode lama
   yang pernah dipakai B tetap tidak bisa dipakai lagi.
3. **Benar:** B kini **boleh** membuat rumah tangga baru atau memakai kode
   undangan lain (dikeluarkan = bebas lagi).
4. Di kartu A sendiri tidak ada tombol keluarkan.
5. Di **Gabung dengan kode**, ketik kode ngawur 11 kali berturut-turut
   (pakai akun yang belum punya rumah tangga, mis. B setelah dikeluarkan).
   **Benar:** setelah 10 kali pesannya berubah menjadi "Terlalu banyak kode
   yang salah. Tunggu sekitar 15 menit". Selama diblokir, kode yang benar pun
   ditolak untuk akun itu saja (akun lain tidak terpengaruh). Jangan lakukan
   ini dengan akun yang sedang Anda perlukan.
6. Cek di dashboard: *Authentication → Sign In / Providers* →
   **Allow anonymous sign-ins** harus **mati**. (Kalau menyala, fungsi di
   database tetap menolak akun anonim, tetapi lebih baik dimatikan.)

### B5. Transaksi, dashboard, dan limit (migrasi 7-8)

Memakai tiga akun yang sama: **A** dan **B** satu rumah tangga (`Keluarga A`,
dengan kantong contoh), **C** di `Keluarga C` (juga dengan kantong contoh).
Masuk ke ketiganya di browser terpisah.

| # | Lakukan | Hasil yang benar |
| --- | --- | --- |
| 1 | A: Beranda → **Catat pengeluaran**. Kantong `Makan dan belanja dapur`, jumlah `10000`, catatan `Warung Bu Tini`, tanggal dibiarkan. | "Transaksi Rp10.000 dicatat." Muncul di **Transaksi terbaru** dengan tulisan "dicatat oleh **(bagian email A sebelum @)** (Anda)". Tanggal bawaan di formulir = **tanggal hari ini di Jakarta**. |
| 2 | B: segarkan Beranda. | B melihat transaksi tadi, bertuliskan "dicatat oleh (nama A)" **tanpa** "(Anda)". Hanya bagian sebelum `@` yang tampil, bukan email lengkap. |
| 3 | C: segarkan Beranda. | C **tidak** melihat transaksi itu, dan pemakaian kantong C tetap Rp0. |
| 4 | B: pada transaksi milik A, buka **Ubah atau hapus**, ganti jumlah jadi `12000` → **Simpan perubahan**. | Berhasil (semua anggota boleh mengubah). Tulisan "dicatat oleh" tetap nama **A**, tidak berubah jadi B. |
| 5 | A: catat lagi `Makan dan belanja dapur` sebesar `30000` (jadi total hari ini Rp42.000 dari limit harian Rp45.000). | Kartu Makan: baris **Harian** berwarna **kuning**, lencana **"Mendekati limit · harian"** (≥ 90%). Baris Mingguan/Bulanan tetap hijau. |
| 6 | A: catat `5000` lagi (total Rp47.000). | Lencana **merah "Melebihi limit · harian"**; tertulis "Lebih Rp2.000 dari limit". Bulanan masih hijau. |
| 7 | Lihat kantong `Sewa/kontrakan`. | Hanya baris **Bulanan** (bukan kantong variabel: tidak ada Harian/Mingguan). |
| 8 | Coba catat jumlah `0`, jumlah `abc`, jumlah `2000000000`. | Masing-masing ditolak dengan pesan Indonesia; isian formulir tidak hilang. |
| 9 | Coba kolom tanggal diisi tanggal besok (di sebagian browser dibatasi otomatis). | Ditolak: "Tanggal tidak boleh di masa depan". |
| 10 | A: **Kelola kantong** → ketuk `Makan dan belanja dapur` → buka bagian **Hapus kantong ini**. | Muncul kotak kuning: "kantong ini berisi N transaksi. Semuanya ikut terhapus permanen…". **Jangan** tekan konfirmasi kecuali ingin mencoba. |
| 11 | A: **Undang anggota** → keluarkan B. B muat ulang Beranda. | B diarahkan ke **Selamat datang**; tidak ada transaksi `Keluarga A` yang terlihat. Di Beranda A, transaksi buatan B (kalau ada) tetap, bertuliskan **"mantan anggota"**. |
| 12 | C: buka `…/?rt=ID_RUMAH_TANGGA_A` (id dari uji B1). | Tetap menampilkan `Keluarga C`; transaksi A tidak terlihat. |

**Catatan zona waktu (WIB).** Periode "hari ini", "minggu ini" (mulai Senin),
dan "bulan ini" dihitung dengan jam **Jakarta**, bukan jam server (UTC).
Contohnya: pukul **00.30 WIB** tanggal 1 Januari = pukul 17.30 UTC tanggal 31
Desember. Pada jam itu Beranda **harus** sudah menganggapnya hari/bulan/tahun
baru. Anda bisa melihatnya sendiri kalau mencatat pengeluaran antara pukul
**00.00–06.59 WIB**: tanggal bawaan di formulir dan pemakaian "Harian"
berpindah ke hari WIB yang baru, padahal di UTC masih kemarin. Bagian A sudah
menguji ini dengan jam palsu (16.59.59 UTC vs 17.00.00 UTC, pergantian
minggu, bulan, dan tahun).

**Batas 1.000 transaksi per rumah tangga** diuji otomatis di bagian A
(mencatat 1.000 transaksi lewat layar tidak praktis). Setelah penuh,
formulir **Catat pengeluaran** diganti pesan batas; menghapus satu transaksi
membuka satu tempat lagi.

### B6. Transaksi pribadi (migrasi 11)

Memakai tiga akun: **A** dan **B** satu rumah tangga (dengan kantong contoh),
**C** di rumah tangga lain. Masuk ke ketiganya di browser terpisah. Ingat:
kantong A dan B sama (satu rumah tangga), tetapi angka per kantong bisa berbeda.

| # | Lakukan | Hasil yang benar |
| --- | --- | --- |
| 1 | A: Beranda → **Catat pengeluaran**: kantong `Hiburan dan jajan`, jumlah `150000`, catatan `kado rahasia`, **centang "Catat sebagai pribadi"**. | "Transaksi pribadi Rp150.000 dicatat." Muncul di **Transaksi terbaru** A dengan lencana **Pribadi**. |
| 2 | B: segarkan Beranda. | Transaksi itu **tidak ada** di daftar B. Hero B: **Terpakai naik Rp150.000**, ada tulisan "Termasuk Rp150.000 pengeluaran pribadi anggota lain (tanpa rincian)". Cincin/kartu **Hiburan dan jajan** milik B **tidak** naik. Ada catatan kecil bahwa angka per kantong bisa berbeda antar anggota. |
| 3 | A: lihat cincin **Hiburan dan jajan**. | Cincin A **naik** (A melihat transaksinya sendiri), berbeda dari B. Itu memang yang diharapkan. |
| 4 | B: **Laporan** → Minggu → pilih tanggal hari ini. | Batang hari ini naik Rp150.000; di rincian tanggal tertulis "+ Rp150.000 pengeluaran pribadi anggota lain (tanpa rincian)" tanpa nama, catatan, atau kantong. **Bulan**: total naik; per kantong tidak. |
| 5 | B: ketuk transaksi bersama milik A (kalau ada) lalu ubah. | Tetap bisa (aturan lama). Pada transaksi bersama milik A **tidak ada** bagian "Transaksi pribadi" (hanya pencatat yang punya). |
| 6 | A: ketuk transaksi pribadi tadi → bagian **Transaksi pribadi** → ubah jadi **Bersama** → simpan. | Peringatan bahwa anggota lain akan melihat perubahan. Setelah disimpan, transaksi **muncul** di daftar B lengkap dengan catatan dan kantong, dan angka "pribadi anggota lain" B turun Rp150.000 (bergerak, tidak hilang). Ini bocoran yang diketahui. |
| 7 | A: jadikan **Pribadi** lagi, lalu **hapus** transaksinya. | Angka total B turun kembali. |
| 8 | A mencatat transaksi pribadi lagi. Lalu A: **Undang anggota** → keluarkan B. | Transaksi pribadi **B** (kalau ada) ikut terhapus; transaksi bersama B tetap ("mantan anggota"). Transaksi pribadi A tetap. |
| 9 | C: Beranda dan Laporan. | Tidak ada pengaruh dari pribadi A/B. |
| 10 | **Kelola kantong** → buka "Hapus kantong ini". | Ada kalimat tetap: transaksi pribadi anggota lain di kantong itu juga ikut terhapus dan tidak ditampilkan. |

Hal yang **tidak** boleh terjadi: B melihat kantong, catatan, nama pencatat,
atau jam transaksi pribadi A di layar mana pun, atau di respons jaringan
(buka alat pengembang browser → Network pada Beranda dan Laporan B, cari
`jumlah` atau `kantong_id` yang tidak ada di daftar B).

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
| A. Uji otomatis | `SEMUA 377 UJI LULUS` |
| B6 | Anggota lain tidak pernah melihat catatan, kantong, atau nama pencatat transaksi pribadi; angkanya hanya ikut ke total |
| B1 langkah 7-10 | Tidak pernah terlihat data rumah tangga lain |
| B2 langkah 3-5 | Tidak ada tombol "Buat / gabung rumah tangga lain"; `/mulai` hanya menjelaskan |
| B2 langkah 8 | "Kode ini sudah dipakai" |
| B2 langkah 9 | "Kode ini sudah kedaluwarsa" |
| B3 / A | "Rumah tangga ini sudah penuh" |
| B4 langkah 2-3 | Anggota yang dikeluarkan tidak melihat rumah tangga itu lagi, dan boleh membuat/bergabung lagi |
| B5 langkah 1-4 | Transaksi A terlihat oleh B (dengan nama A), tidak terlihat oleh C; B boleh mengubah, pencatat tidak berubah |
| B5 langkah 5-7 | ≥ 90% kuning "Mendekati limit"; ≥ 100% merah "Melebihi limit" dengan periode pemicunya; kantong non-variabel hanya Bulanan |
| B5 langkah 8-9 | Jumlah ≤ 0 / bukan angka / > Rp1 miliar dan tanggal masa depan ditolak |
| B5 langkah 10-11 | Peringatan hapus kantong menyebut jumlah transaksi; anggota yang dikeluarkan tidak melihat apa pun |
| B4 langkah 5 | Setelah 10 kode salah: "Terlalu banyak kode yang salah" |
| C | Tanpa login: diarahkan ke Masuk; API menolak membaca |

---

## Jika migrasi 6 gagal ("MIGRASI 6 DIBATALKAN")

Artinya di database Anda ada akun yang **masih menjadi anggota lebih dari satu
rumah tangga** (mis. dari uji manual Tahap 2 yang dulu menyuruh satu akun
bergabung ke rumah tangga kedua). Migrasi sengaja **berhenti dan tidak
menghapus apa pun**; Anda yang memutuskan. Seluruh file dibungkus
`begin; ... commit;`, jadi saat berhenti **tidak ada perubahan yang tersisa**
(indeks lama tetap ada, fungsi lama tetap utuh). Kalau muncul pesan
"current transaction is aborted", jalankan `rollback;` lalu lanjutkan.

Sebelum menjalankan migrasi 6, Anda juga bisa mengecek lebih dulu dengan query
"langkah a" di `supabase/README.md` bagian 1.

1. **Lihat siapa saja** (SQL Editor, hanya menampilkan):

   ```sql
   select u.email, rt.nama as rumah_tangga, a.peran, a.bergabung_pada,
          a.rumah_tangga_id, a.user_id
   from public.anggota_rumah_tangga a
   join auth.users u on u.id = a.user_id
   join public.rumah_tangga rt on rt.id = a.rumah_tangga_id
   where a.user_id in (
     select user_id from public.anggota_rumah_tangga
     group by user_id having count(*) > 1
   )
   order by u.email, a.bergabung_pada;
   ```

2. **Pilih** satu rumah tangga yang dipertahankan untuk tiap akun. Untuk
   rumah tangga yang dilepas, ada dua jalan:
   - Lewat aplikasi: pembuat rumah tangga itu memakai **Undang anggota →
     Keluarkan** (tidak bisa kalau akun itu sendiri pembuatnya).
   - Lewat SQL (khusus data demo; **tidak bisa dibatalkan**), ganti dua nilai
     dengan `rumah_tangga_id` dan `user_id` dari hasil langkah 1:

     ```sql
     delete from public.anggota_rumah_tangga
     where rumah_tangga_id = 'ID_RUMAH_TANGGA_YANG_DILEPAS'
       and user_id = 'ID_AKUN';
     ```

     Kalau yang dilepas itu satu-satunya anggota dan rumah tangganya jadi
     kosong, rumah tangga itu tak terlihat siapa pun; boleh dibuang sekalian
     (kantong dan kodenya ikut terhapus):

     ```sql
     delete from public.rumah_tangga where id = 'ID_RUMAH_TANGGA_KOSONG';
     ```

3. Jalankan ulang `20261218000006_satu_rumah_tangga.sql`. Hasil yang benar:
   `Success. No rows returned`.
