-- =====================================================================
-- MIGRASI 2 dari 3: KEAMANAN (RLS + izin akses)
-- =====================================================================
-- Cara memakai: SQL Editor -> New query -> tempel seluruh isi -> Run.
-- Jalankan SETELAH migrasi 1. Aman dijalankan ulang.
--
-- Ada dua "gembok" yang harus sama-sama terbuka agar API bisa menyentuh
-- sebuah tabel (project Supabase Anda tidak memberi akses otomatis):
--
--   GEMBOK 1 - GRANT : izin tingkat tabel. "Role X boleh mencoba
--                      select/insert/update/delete di tabel ini."
--   GEMBOK 2 - RLS   : izin tingkat BARIS (Row Level Security). "Dari
--                      tabel itu, baris mana yang boleh dilihat/diubah."
--
-- Prinsip yang kita pakai:
--   * Role `anon` (pengunjung belum login) TIDAK diberi apa pun.
--   * Role `authenticated` (sudah login) diberi izin SEKECIL mungkin.
--   * Hal sensitif (membuat rumah tangga, membuat/memakai kode undangan)
--     TIDAK diizinkan lewat tabel langsung, hanya lewat fungsi di migrasi 3.
-- =====================================================================


-- ---------------------------------------------------------------------
-- A. Fungsi pembantu di schema "private"
-- ---------------------------------------------------------------------
-- Policy sering perlu bertanya: "apakah user ini anggota rumah tangga X?".
-- Jawabannya ada di tabel anggota_rumah_tangga, yang juga dijaga RLS.
-- Kalau policy tabel itu bertanya ke tabelnya sendiri, terjadi putaran
-- tak berujung ("infinite recursion"). Solusinya: pertanyaan itu dijawab
-- fungsi "security definer" = fungsi yang berjalan dengan hak pemilik
-- fungsi (postgres), sehingga RLS tidak ikut menghalangi PERTANYAANNYA.
-- (Itulah juga sebabnya kita TIDAK memakai "force row level security".)
--
-- Fungsi ini ditaruh di schema "private", yang TIDAK dibuka ke API
-- Supabase, jadi orang tidak bisa memanggilnya langsung dari luar.
-- Hanya policy (di dalam database) yang memakainya.
--
-- "set search_path = ''" = fungsi wajib menulis nama lengkap
-- (public.tabel), mencegah trik pengalihan nama yang berbahaya pada
-- fungsi security definer.
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- Apakah pengguna yang sedang login adalah ANGGOTA rumah tangga ini?
create or replace function private.adalah_anggota(p_rumah_tangga_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.anggota_rumah_tangga a
    where a.rumah_tangga_id = p_rumah_tangga_id
      and a.user_id = (select auth.uid())
  );
$$;

-- Apakah pengguna yang sedang login adalah PEMBUAT rumah tangga ini?
create or replace function private.adalah_pembuat(p_rumah_tangga_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.anggota_rumah_tangga a
    where a.rumah_tangga_id = p_rumah_tangga_id
      and a.user_id = (select auth.uid())
      and a.peran = 'pembuat'
  );
$$;

-- Batas anggota per rumah tangga. Ditaruh di satu tempat agar kalau ingin
-- diganti, cukup ubah angka ini. (Angka yang sama ada di aplikasi:
-- src/lib/konstanta.ts.)
create or replace function private.maks_anggota()
returns integer
language sql
immutable
set search_path = ''
as $$ select 4; $$;

-- Izin menjalankan fungsi: hanya pengguna login. Secara bawaan Postgres
-- mengizinkan SEMUA orang menjalankan fungsi baru, jadi kita cabut dulu.
revoke all on function private.adalah_anggota(uuid) from public, anon;
revoke all on function private.adalah_pembuat(uuid) from public, anon;
revoke all on function private.maks_anggota() from public, anon;
grant execute on function private.adalah_anggota(uuid) to authenticated;
grant execute on function private.adalah_pembuat(uuid) to authenticated;
grant execute on function private.maks_anggota() to authenticated;


-- ---------------------------------------------------------------------
-- B. Nyalakan RLS di semua tabel
-- ---------------------------------------------------------------------
-- Begitu RLS menyala, TANPA policy tidak ada satu baris pun yang terlihat.
-- Policy di bagian D lah yang membuka akses sedikit demi sedikit.
alter table public.rumah_tangga enable row level security;
alter table public.anggota_rumah_tangga enable row level security;
alter table public.kode_undangan enable row level security;
alter table public.kantong enable row level security;


-- ---------------------------------------------------------------------
-- C. GRANT (gembok 1): izin tingkat tabel
-- ---------------------------------------------------------------------
-- Mulai dari nol: cabut semua izin lama dari anon dan authenticated,
-- baru beri yang memang perlu. Dengan begini hasil akhirnya selalu sama
-- walau file ini dijalankan berulang kali.
revoke all on table public.rumah_tangga from anon, authenticated;
revoke all on table public.anggota_rumah_tangga from anon, authenticated;
revoke all on table public.kode_undangan from anon, authenticated;
revoke all on table public.kantong from anon, authenticated;

-- rumah_tangga: hanya BACA. Membuat rumah tangga lewat fungsi
-- buat_rumah_tangga() (migrasi 3), supaya pembuatnya otomatis tercatat
-- sebagai anggota.
grant select on public.rumah_tangga to authenticated;

-- anggota_rumah_tangga: hanya BACA. Bergabung hanya lewat
-- gabung_dengan_kode(), jadi tidak ada yang bisa memasukkan dirinya
-- sendiri ke rumah tangga orang lain.
grant select on public.anggota_rumah_tangga to authenticated;

-- kode_undangan: BACA dan HAPUS (membatalkan kode). Tidak ada INSERT:
-- kode hanya lahir dari fungsi buat_kode_undangan(), supaya tidak ada
-- yang bisa membuat kode lemah ("AAAA") atau yang berlaku 100 tahun.
grant select, delete on public.kode_undangan to authenticated;

-- kantong: semua boleh, tapi untuk INSERT dan UPDATE kita sebut KOLOM
-- yang boleh disentuh. Hasilnya: kolom id, dibuat_pada, dan kolom hitungan
-- tidak bisa dipalsukan, dan kolom rumah_tangga_id TIDAK bisa diubah
-- (jadi kantong tidak bisa "dipindahkan" ke rumah tangga lain).
grant select, delete on public.kantong to authenticated;
grant insert (rumah_tangga_id, nama, limit_bulanan, variabel, urutan)
  on public.kantong to authenticated;
grant update (nama, limit_bulanan, variabel, urutan)
  on public.kantong to authenticated;


-- ---------------------------------------------------------------------
-- D. Policy (gembok 2): aturan per baris
-- ---------------------------------------------------------------------
-- using      = baris mana yang BOLEH DILIHAT / DITARGETKAN (select, update,
--              delete). Baris yang tidak lolos dianggap "tidak ada".
-- with check = baris BARU / hasil perubahan harus memenuhi syarat ini
--              (insert, update). Kalau tidak, ditolak dengan error.
-- "(select auth.uid())" = id pengguna yang sedang login.
--
-- "drop policy if exists" di depan membuat file ini bisa dijalankan ulang.

-- rumah_tangga: lihat hanya rumah tangga tempat saya menjadi anggota.
drop policy if exists "rumah_tangga: anggota boleh lihat" on public.rumah_tangga;
create policy "rumah_tangga: anggota boleh lihat"
  on public.rumah_tangga for select to authenticated
  using (private.adalah_anggota(id));

-- anggota_rumah_tangga: lihat daftar anggota hanya di rumah tangga saya.
drop policy if exists "anggota: sesama anggota boleh lihat" on public.anggota_rumah_tangga;
create policy "anggota: sesama anggota boleh lihat"
  on public.anggota_rumah_tangga for select to authenticated
  using (private.adalah_anggota(rumah_tangga_id));

-- kode_undangan: HANYA pembuat rumah tangga itu yang boleh melihat kodenya.
-- Anggota biasa dan orang luar tidak melihat apa pun.
drop policy if exists "kode: pembuat boleh lihat" on public.kode_undangan;
create policy "kode: pembuat boleh lihat"
  on public.kode_undangan for select to authenticated
  using (private.adalah_pembuat(rumah_tangga_id));

-- Pembuat boleh membatalkan (menghapus) kode yang BELUM terpakai.
drop policy if exists "kode: pembuat boleh batalkan" on public.kode_undangan;
create policy "kode: pembuat boleh batalkan"
  on public.kode_undangan for delete to authenticated
  using (private.adalah_pembuat(rumah_tangga_id) and dipakai_pada is null);

-- kantong: semua anggota rumah tangga boleh lihat, tambah, ubah, hapus
-- kantong di rumah tangganya SENDIRI.
drop policy if exists "kantong: anggota boleh lihat" on public.kantong;
create policy "kantong: anggota boleh lihat"
  on public.kantong for select to authenticated
  using (private.adalah_anggota(rumah_tangga_id));

drop policy if exists "kantong: anggota boleh tambah" on public.kantong;
create policy "kantong: anggota boleh tambah"
  on public.kantong for insert to authenticated
  with check (private.adalah_anggota(rumah_tangga_id));

drop policy if exists "kantong: anggota boleh ubah" on public.kantong;
create policy "kantong: anggota boleh ubah"
  on public.kantong for update to authenticated
  using (private.adalah_anggota(rumah_tangga_id))
  with check (private.adalah_anggota(rumah_tangga_id));

drop policy if exists "kantong: anggota boleh hapus" on public.kantong;
create policy "kantong: anggota boleh hapus"
  on public.kantong for delete to authenticated
  using (private.adalah_anggota(rumah_tangga_id));
