-- =====================================================================
-- MIGRASI 1 dari 3: TABEL
-- =====================================================================
-- Cara memakai: buka Supabase -> SQL Editor -> New query, tempel SELURUH
-- isi file ini, lalu klik Run. Jalankan file ini PERTAMA.
--
-- File ini aman dijalankan ulang ("create table if not exists" berarti:
-- kalau tabelnya sudah ada, dilewati). File ini membuat tabel dan LANGSUNG
-- menyalakan RLS di bagian paling bawah (supaya tidak ada jeda di mana
-- tabel terbuka). Aturan akses lengkap (policy & GRANT) ada di migrasi 2.
-- Jadi: setelah migrasi 1 saja, JANGAN dulu dipakai. Lanjutkan sampai 3.
--
-- Ada 4 tabel:
--   rumah_tangga          : satu baris = satu rumah tangga
--   anggota_rumah_tangga  : siapa (pengguna) ada di rumah tangga mana
--   kode_undangan         : kode untuk mengajak orang bergabung
--   kantong               : kantong anggaran milik sebuah rumah tangga
--
-- Catatan istilah:
--   uuid        = nomor identitas acak yang unik (contoh: 3f2b...-...).
--   references  = "kunci asing": nilainya harus ada di tabel lain.
--   on delete cascade = kalau induknya dihapus, baris anaknya ikut terhapus.
--   check (...) = aturan yang menolak data tidak masuk akal.
--   auth.users  = tabel pengguna bawaan Supabase (email, kata sandi, dll).
--                 Kita tidak mengubahnya; kita hanya "menunjuk" id-nya.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. rumah_tangga
-- ---------------------------------------------------------------------
create table if not exists public.rumah_tangga (
  id uuid primary key default gen_random_uuid(),
  -- Nama 1-60 huruf. btrim() membuang spasi di ujung, jadi "   " ditolak.
  nama text not null check (char_length(btrim(nama)) between 1 and 60),
  -- Siapa pembuatnya. Kalau akun pembuat dihapus, rumah tangga tetap ada
  -- (kolom ini jadi kosong), supaya anggota lain tidak kehilangan data.
  dibuat_oleh uuid references auth.users (id) on delete set null,
  dibuat_pada timestamptz not null default now()
);


-- ---------------------------------------------------------------------
-- 2. anggota_rumah_tangga
-- ---------------------------------------------------------------------
-- Satu baris = "pengguna X adalah anggota rumah tangga Y".
-- Primary key gabungan (rumah_tangga_id, user_id) membuat pengguna yang
-- sama tidak bisa tercatat dua kali di rumah tangga yang sama.
-- Tetapi satu pengguna BOLEH punya banyak baris (di rumah tangga berbeda).
create table if not exists public.anggota_rumah_tangga (
  rumah_tangga_id uuid not null
    references public.rumah_tangga (id) on delete cascade,
  user_id uuid not null
    references auth.users (id) on delete cascade,
  -- 'pembuat' = yang membuat rumah tangga (boleh membuat kode undangan).
  -- 'anggota' = yang bergabung lewat kode.
  peran text not null default 'anggota'
    check (peran in ('pembuat', 'anggota')),
  bergabung_pada timestamptz not null default now(),
  primary key (rumah_tangga_id, user_id)
);

-- Indeks = "daftar isi" agar pencarian "rumah tangga milik user ini" cepat.
create index if not exists anggota_rumah_tangga_user_idx
  on public.anggota_rumah_tangga (user_id);


-- ---------------------------------------------------------------------
-- 3. kode_undangan
-- ---------------------------------------------------------------------
-- Kode berbentuk 16 karakter huruf besar/angka (0-9, A-F), dibuat oleh
-- fungsi database di migrasi 3 (bukan diketik manual), supaya sulit ditebak.
create table if not exists public.kode_undangan (
  id uuid primary key default gen_random_uuid(),
  rumah_tangga_id uuid not null
    references public.rumah_tangga (id) on delete cascade,
  kode text not null unique check (kode ~ '^[0-9A-F]{16}$'),
  dibuat_oleh uuid references auth.users (id) on delete set null,
  dibuat_pada timestamptz not null default now(),
  -- Berlaku 7 hari sejak dibuat.
  kedaluwarsa_pada timestamptz not null default (now() + interval '7 days'),
  -- Sekali pakai: kalau dipakai_pada terisi, kode itu sudah terpakai.
  dipakai_oleh uuid references auth.users (id) on delete set null,
  dipakai_pada timestamptz
);

create index if not exists kode_undangan_rumah_tangga_idx
  on public.kode_undangan (rumah_tangga_id);


-- ---------------------------------------------------------------------
-- 4. kantong
-- ---------------------------------------------------------------------
-- Nilai uang disimpan sebagai bilangan bulat Rupiah (bigint), tanpa sen.
-- Alasan: Rupiah praktis tidak memakai sen, dan bilangan bulat tidak
-- mengalami galat pembulatan seperti angka desimal.
create table if not exists public.kantong (
  id uuid primary key default gen_random_uuid(),
  rumah_tangga_id uuid not null
    references public.rumah_tangga (id) on delete cascade,
  nama text not null check (char_length(btrim(nama)) between 1 and 60),
  -- Batas atas 1 triliun hanya untuk menolak angka ngawur / salah ketik.
  limit_bulanan bigint not null
    check (limit_bulanan between 0 and 1000000000000),
  -- "Kantong variabel" = pengeluarannya naik-turun tiap hari (makan,
  -- transportasi, hiburan), jadi perlu limit harian & mingguan juga.
  variabel boolean not null default false,

  -- Dua kolom di bawah DIHITUNG OTOMATIS oleh database ("generated column")
  -- dari limit_bulanan, jadi tidak mungkin tidak sinkron:
  --   harian   = bulanan / 30
  --   mingguan = bulanan x 7 / 30
  -- Hasilnya dibulatkan ke Rupiah terdekat (mis. 350.000 / 30 = 11.666,67
  -- disimpan 11.667). Untuk kantong non-variabel nilainya kosong (NULL).
  -- Kolom ini tetap DISIMPAN di tabel ("stored"), bukan dihitung saat dibaca.
  limit_harian bigint generated always as (
    case when variabel then round(limit_bulanan / 30.0)::bigint end
  ) stored,
  limit_mingguan bigint generated always as (
    case when variabel then round(limit_bulanan * 7 / 30.0)::bigint end
  ) stored,

  -- Urutan tampil di layar (kecil = di atas). Diisi oleh aplikasi.
  urutan integer not null default 0,
  dibuat_pada timestamptz not null default now()
);

-- Dalam satu rumah tangga, dua kantong tidak boleh bernama sama
-- (huruf besar/kecil dan spasi di ujung dianggap sama).
create unique index if not exists kantong_nama_unik
  on public.kantong (rumah_tangga_id, lower(btrim(nama)));


-- ---------------------------------------------------------------------
-- 5. Nyalakan RLS segera (pengaman jeda antar-migrasi)
-- ---------------------------------------------------------------------
-- RLS (Row Level Security) tanpa policy = tidak ada baris yang terlihat.
-- Jadi walaupun Anda berhenti setelah migrasi 1, isi tabel tidak bisa
-- dibaca lewat API. Migrasi 2 lalu menambahkan policy yang membuka akses
-- sedikit demi sedikit. Perintah ini aman diulang.
alter table public.rumah_tangga enable row level security;
alter table public.anggota_rumah_tangga enable row level security;
alter table public.kode_undangan enable row level security;
alter table public.kantong enable row level security;
