-- =====================================================================
-- MIGRASI 11: TRANSAKSI PRIBADI (Tahap 4b)
-- =====================================================================
-- Cara memakai: SQL Editor -> New query -> tempel seluruh isi -> Run.
-- Jalankan SETELAH migrasi 1-9. Migrasi 10 (bila ada, perbaikan lain) tidak
-- dibutuhkan dan tidak diubah di sini. Aman dijalankan ulang. Migrasi lama
-- TIDAK diubah. Dibungkus begin/commit: semua berhasil atau tidak sama sekali.
--
-- URUTAN YANG AMAN: jalankan file ini LEBIH DULU, baru pasang versi aplikasi
-- yang memakainya. Aplikasi lama tidak bisa membuat transaksi pribadi, jadi
-- tidak ada data yang tersembunyi selama aplikasi lama masih berjalan.
--
-- JANGAN PERNAH mengembalikan policy lama (semua anggota melihat semua baris)
-- setelah ada transaksi pribadi: itu langsung membuka semuanya.
--
-- APA ITU TRANSAKSI PRIBADI
--   Satu transaksi bisa ditandai `pribadi`. Hanya PENCATATNYA yang melihat
--   catatan, kantong asal, dan identitas pencatatnya. Anggota lain hanya
--   melihat ANGKANYA ikut terhitung ke total pengeluaran rumah tangga
--   (tanggal dan jumlah per hari, tanpa kantong, tanpa catatan, tanpa nama).
--
-- KEPUTUSAN PRODUK YANG DITERAPKAN DI SINI
--   1. Angka pribadi anggota lain dihitung ke TOTAL saja, bukan ke kantong.
--      Karena itu fungsi agregat tidak punya kolom kantong sama sekali.
--   2. Anggota dikeluarkan, atau akunnya dihapus: transaksi PRIBADI-nya ikut
--      dihapus (yang bersama tetap ada). Kalau tidak, barisnya tak terlihat
--      siapa pun, tak bisa dihapus siapa pun, tetapi tetap ikut terhitung.
--   3. Angka dibuka per HARI (dibutuhkan batang harian di Laporan).
--
-- BOCORAN YANG SENGAJA MASIH ADA (lihat juga docs/UJI_PRIVASI.md)
--   Anggota lain tahu TANGGAL dan JUMLAH (jumlah transaksi pribadi pada hari
--   itu dijumlahkan). Bila hari itu hanya ada satu, jumlahnya = jumlah
--   transaksinya. Pada rumah tangga 2 orang, pencatatnya pasti yang satunya.
--   Mengubah transaksi bersama menjadi pribadi (atau sebaliknya) terlihat
--   sebagai angka yang berpindah. Menghapus kantong ikut menghapus transaksi
--   pribadi di dalamnya (kunci gabungan migrasi 7, on delete cascade).
--
-- Isi file ini:
--   1. Kolom `pribadi`
--   2. Policy lihat, ubah, hapus (baris pribadi hanya untuk pencatatnya)
--   3. Penjaga kolom: hanya pencatat yang boleh mengubah `pribadi`
--   4. Pembersih baris pribadi yatim (anggota keluar / akun dihapus)
--   5. Fungsi agregat SECURITY DEFINER (satu-satunya) + dua pembungkus
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1. Kolom `pribadi`
-- ---------------------------------------------------------------------
-- Baris lama otomatis `false` (bersama): tidak ada yang berubah bagi mereka.
alter table public.transaksi
  add column if not exists pribadi boolean not null default false;

-- Izin kolom (gembok 1). `pribadi` boleh diisi saat INSERT dan diubah saat
-- UPDATE; siapa yang boleh mengubahnya dijaga trigger di bagian 3.
grant insert (rumah_tangga_id, kantong_id, jumlah, catatan, tanggal, pribadi)
  on public.transaksi to authenticated;
grant update (kantong_id, jumlah, catatan, tanggal, pribadi)
  on public.transaksi to authenticated;


-- ---------------------------------------------------------------------
-- 2. Policy (gembok 2)
-- ---------------------------------------------------------------------
-- Aturan terlihat: anggota rumah tangga itu, DAN (baris bersama, ATAU
-- pencatatnya adalah saya). Baris pribadi tanpa pencatat (dicatat_oleh NULL)
-- tidak terlihat siapa pun; di bagian 4 baris seperti itu dihapus.
--
-- Policy ubah dan hapus memakai syarat yang SAMA, jadi anggota lain yang
-- menebak id transaksi pribadi mendapat "0 baris", persis seperti id yang
-- tidak ada: tidak ada galat berbeda yang bisa dipakai untuk mengintip.
drop policy if exists "transaksi: anggota boleh lihat" on public.transaksi;
create policy "transaksi: anggota boleh lihat"
  on public.transaksi for select to authenticated
  using (
    private.adalah_anggota(rumah_tangga_id)
    and (not pribadi or dicatat_oleh = (select auth.uid()))
  );

drop policy if exists "transaksi: anggota boleh ubah" on public.transaksi;
create policy "transaksi: anggota boleh ubah"
  on public.transaksi for update to authenticated
  using (
    private.adalah_anggota(rumah_tangga_id)
    and (not pribadi or dicatat_oleh = (select auth.uid()))
  )
  with check (
    private.adalah_anggota(rumah_tangga_id)
    and (not pribadi or dicatat_oleh = (select auth.uid()))
  );

drop policy if exists "transaksi: anggota boleh hapus" on public.transaksi;
create policy "transaksi: anggota boleh hapus"
  on public.transaksi for delete to authenticated
  using (
    private.adalah_anggota(rumah_tangga_id)
    and (not pribadi or dicatat_oleh = (select auth.uid()))
  );
-- Policy tambah (migrasi 7) tidak berubah: anggota boleh menambah, dan
-- pencatatnya HARUS dirinya sendiri.


-- ---------------------------------------------------------------------
-- 3. Penjaga kolom: `pribadi` hanya boleh diubah oleh pencatatnya
-- ---------------------------------------------------------------------
-- Sama dengan fungsi di migrasi 7, ditambah satu aturan. Tanpa aturan ini,
-- anggota lain bisa menyembunyikan transaksi BERSAMA milik orang lain (dengan
-- menjadikannya pribadi) dan, sebaliknya, tidak bisa membukanya: baris
-- pribadi memang tidak terlihat olehnya, jadi UPDATE-nya 0 baris.
-- Bila dijalankan dari SQL Editor sebagai admin (tidak ada pengguna login),
-- aturan ini tidak berlaku, seperti aturan pencatat di migrasi 7.
create or replace function private.jaga_kolom_transaksi()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then
      new.dicatat_oleh := auth.uid();
    end if;
    return new;
  end if;

  if new.id is distinct from old.id
     or new.rumah_tangga_id is distinct from old.rumah_tangga_id
     or new.dibuat_pada is distinct from old.dibuat_pada
     or (new.dicatat_oleh is distinct from old.dicatat_oleh
         and new.dicatat_oleh is not null) then
    raise exception 'kolom_terkunci';
  end if;

  if new.pribadi is distinct from old.pribadi
     and auth.uid() is not null
     and old.dicatat_oleh is distinct from auth.uid() then
    raise exception 'kolom_terkunci';
  end if;
  return new;
end;
$$;

revoke all on function private.jaga_kolom_transaksi() from public, anon;
-- (trigger transaksi_jaga_kolom dari migrasi 7 sudah memakai fungsi ini)


-- ---------------------------------------------------------------------
-- 4. Pembersih baris pribadi yatim
-- ---------------------------------------------------------------------
-- Dua jaring, karena urutan kerja Postgres saat sebuah akun dihapus tidak
-- dijamin (keanggotaan terhapus dulu, atau kolom pencatat dikosongkan dulu):
--   a. Anggota hilang dari rumah tangga (dikeluarkan, atau akunnya dihapus
--      sehingga keanggotaannya ikut terhapus): hapus transaksi PRIBADI yang
--      ia catat di rumah tangga itu.
--   b. Pencatat dikosongkan oleh database (akun dihapus: on delete set null):
--      hapus baris pribadi itu.
-- Keduanya "security definer" agar boleh menghapus baris yang tak terlihat
-- pemanggilnya; keduanya tidak menerima masukan apa pun dari pengguna.
create or replace function private.hapus_pribadi_anggota_keluar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.transaksi
  where rumah_tangga_id = old.rumah_tangga_id
    and dicatat_oleh = old.user_id
    and pribadi;
  return null;
end;
$$;

revoke all on function private.hapus_pribadi_anggota_keluar() from public, anon, authenticated;

drop trigger if exists anggota_hapus_pribadi on public.anggota_rumah_tangga;
create trigger anggota_hapus_pribadi
  after delete on public.anggota_rumah_tangga
  for each row execute function private.hapus_pribadi_anggota_keluar();

create or replace function private.hapus_pribadi_yatim()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.transaksi where id = new.id and pribadi;
  return null;
end;
$$;

revoke all on function private.hapus_pribadi_yatim() from public, anon, authenticated;

drop trigger if exists transaksi_hapus_yatim on public.transaksi;
create trigger transaksi_hapus_yatim
  after update of dicatat_oleh on public.transaksi
  for each row
  when (old.dicatat_oleh is not null and new.dicatat_oleh is null and new.pribadi)
  execute function private.hapus_pribadi_yatim();


-- ---------------------------------------------------------------------
-- 5. Fungsi agregat: jumlah pribadi anggota LAIN per tanggal
-- ---------------------------------------------------------------------
-- Ini SATU-SATUNYA fungsi "security definer" yang membaca baris pribadi
-- orang lain, sehingga sengaja dibuat sekecil mungkin:
--   * Hasil HANYA dua kolom: tanggal dan jumlah. Tidak ada kantong, catatan,
--     id, pencatat, jam dibuat, maupun banyaknya transaksi.
--   * Hanya baris `pribadi` yang BUKAN milik pemanggil. Baris milik sendiri
--     dan baris bersama sudah dihitung oleh fungsi lama (laporan_harian dan
--     ringkasan_kantong) lewat RLS; jadi angkanya tidak dihitung dua kali.
--   * Diperiksa dulu: sudah login, bukan akun anonim, anggota rumah tangga
--     itu (galat 'bukan_anggota' SAMA baik rumah tangganya ada maupun tidak),
--     dan rentang tanggal sah (maksimal 400 hari, sama dengan laporan_harian).
--   * set search_path = '' (semua nama ditulis lengkap).
--   * Ditaruh di schema "private" (tidak dibuka ke API). Aplikasi hanya
--     memanggil dua pembungkus publik di bawah, yang berjalan dengan hak
--     pemanggil dan hanya meneruskan pemanggilan ini.
create or replace function private.jumlah_pribadi_lain(
  p_rumah_tangga_id uuid,
  p_dari date,
  p_sampai date
)
returns table (
  tanggal date,
  jumlah bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_saya uuid := auth.uid();
begin
  if v_saya is null then
    raise exception 'belum_login';
  end if;
  if private.adalah_anonim() then
    raise exception 'akun_anonim';
  end if;
  if not private.adalah_anggota(p_rumah_tangga_id) then
    raise exception 'bukan_anggota';
  end if;
  if p_dari is null or p_sampai is null
     or p_sampai < p_dari
     or p_sampai - p_dari > 400 then
    raise exception 'rentang_tidak_valid';
  end if;

  return query
    select t.tanggal,
           sum(t.jumlah)::bigint
    from public.transaksi t
    where t.rumah_tangga_id = p_rumah_tangga_id
      and t.pribadi
      and t.dicatat_oleh is distinct from v_saya
      and t.tanggal >= p_dari
      and t.tanggal <= p_sampai
    group by t.tanggal
    order by t.tanggal;
end;
$$;

revoke all on function private.jumlah_pribadi_lain(uuid, date, date) from public, anon;
grant execute on function private.jumlah_pribadi_lain(uuid, date, date) to authenticated;


-- Pembungkus 1: dipakai halaman Laporan (batang harian, kalender, total bulan).
create or replace function public.laporan_pribadi_lain(
  p_rumah_tangga_id uuid,
  p_dari date,
  p_sampai date
)
returns table (
  tanggal date,
  jumlah bigint
)
language sql
stable
set search_path = ''
as $$
  select * from private.jumlah_pribadi_lain(p_rumah_tangga_id, p_dari, p_sampai);
$$;

revoke all on function public.laporan_pribadi_lain(uuid, date, date) from public, anon;
grant execute on function public.laporan_pribadi_lain(uuid, date, date) to authenticated;


-- Pembungkus 2: dipakai Beranda (hero: total terpakai hari/minggu/bulan ini).
-- Periodenya SAMA PERSIS dengan migrasi 8 (WIB, minggu mulai Senin). Fungsi
-- inti menerima "waktu acuan" agar bisa diuji dengan jam palsu (seperti
-- private.hitung_ringkasan); aplikasi hanya memakai fungsi publik di bawahnya
-- yang selalu memakai now().
create or replace function private.hitung_ringkasan_pribadi_lain(
  p_rumah_tangga_id uuid,
  p_sekarang timestamptz
)
returns table (
  hari_ini date,
  awal_minggu date,
  awal_bulan date,
  terpakai_harian bigint,
  terpakai_mingguan bigint,
  terpakai_bulanan bigint
)
language plpgsql
stable
set search_path = ''
as $$
declare
  v_hari   date := (p_sekarang at time zone 'Asia/Jakarta')::date;
  v_minggu date := v_hari - (extract(isodow from v_hari)::integer - 1);
  v_bulan  date := date_trunc('month', v_hari::timestamp)::date;
  v_awal   date := least(v_minggu, v_bulan);
begin
  -- Pemeriksaan login/anggota dilakukan oleh fungsi inti di bawah.
  return query
    select v_hari,
           v_minggu,
           v_bulan,
           coalesce(sum(x.jumlah) filter (where x.tanggal = v_hari), 0)::bigint,
           coalesce(sum(x.jumlah) filter (where x.tanggal >= v_minggu), 0)::bigint,
           coalesce(sum(x.jumlah) filter (where x.tanggal >= v_bulan), 0)::bigint
    from private.jumlah_pribadi_lain(p_rumah_tangga_id, v_awal, v_hari) x;
end;
$$;

revoke all on function private.hitung_ringkasan_pribadi_lain(uuid, timestamptz) from public, anon;
grant execute on function private.hitung_ringkasan_pribadi_lain(uuid, timestamptz) to authenticated;

create or replace function public.ringkasan_pribadi_lain(p_rumah_tangga_id uuid)
returns table (
  hari_ini date,
  awal_minggu date,
  awal_bulan date,
  terpakai_harian bigint,
  terpakai_mingguan bigint,
  terpakai_bulanan bigint
)
language sql
stable
set search_path = ''
as $$
  select * from private.hitung_ringkasan_pribadi_lain(p_rumah_tangga_id, now());
$$;

revoke all on function public.ringkasan_pribadi_lain(uuid) from public, anon;
grant execute on function public.ringkasan_pribadi_lain(uuid) to authenticated;

-- Minta API Supabase memuat ulang daftar fungsi/kolom (biasanya otomatis).
notify pgrst, 'reload schema';

commit;
