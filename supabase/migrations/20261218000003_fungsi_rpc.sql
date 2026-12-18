-- =====================================================================
-- MIGRASI 3 dari 3: FUNGSI DATABASE (RPC)
-- =====================================================================
-- Cara memakai: SQL Editor -> New query -> tempel seluruh isi -> Run.
-- Jalankan SETELAH migrasi 1 dan 2. Aman dijalankan ulang
-- ("create or replace" = buat, atau timpa kalau sudah ada).
--
-- RPC = "Remote Procedure Call": fungsi di database yang bisa dipanggil
-- aplikasi lewat supabase.rpc('nama_fungsi', {...}). Kita memakainya untuk
-- tindakan yang tidak boleh dilakukan lewat tabel langsung, karena butuh
-- pemeriksaan berlapis yang HARUS terjadi sekaligus dan tidak boleh
-- dilewati (misalnya: cek kode, cek penuh, lalu masuk, dalam satu langkah).
--
-- Istilah:
--   security definer = fungsi jalan dengan hak pemilik fungsi (bisa
--                      melewati RLS). Berbahaya kalau ceroboh, jadi tiap
--                      fungsi di bawah SELALU memeriksa siapa pemanggilnya
--                      (auth.uid()) dan hak-nya sebelum melakukan apa pun.
--   security invoker = fungsi jalan dengan hak PEMANGGIL, jadi RLS tetap
--                      berlaku (ini bawaan Postgres).
--   raise exception 'xxx' = hentikan dan batalkan SEMUA perubahan fungsi
--                      itu; teks 'xxx' dibaca aplikasi lalu diterjemahkan
--                      jadi pesan Indonesia yang ramah.
--   for update = "kunci baris ini sebentar": kalau dua orang menekan tombol
--                      bersamaan, mereka antre, bukan saling menyerobot.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. buat_rumah_tangga(nama) -> id rumah tangga baru
-- ---------------------------------------------------------------------
-- Membuat rumah tangga DAN langsung mencatat pembuatnya sebagai anggota
-- berperan 'pembuat', dalam satu langkah (semua berhasil atau semua batal).
create or replace function public.buat_rumah_tangga(p_nama text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid  uuid := auth.uid();
  v_nama text := btrim(coalesce(p_nama, ''));
  v_id   uuid;
begin
  if v_uid is null then
    raise exception 'belum_login';
  end if;
  if char_length(v_nama) < 1 or char_length(v_nama) > 60 then
    raise exception 'nama_tidak_valid';
  end if;

  insert into public.rumah_tangga (nama, dibuat_oleh)
  values (v_nama, v_uid)
  returning id into v_id;

  insert into public.anggota_rumah_tangga (rumah_tangga_id, user_id, peran)
  values (v_id, v_uid, 'pembuat');

  return v_id;
end;
$$;


-- ---------------------------------------------------------------------
-- 2. buat_kode_undangan(id rumah tangga) -> kode (teks 16 karakter)
-- ---------------------------------------------------------------------
-- Hanya PEMBUAT rumah tangga yang boleh. Kode: sekali pakai, berlaku 7
-- hari (diatur default kolom di migrasi 1). Ditolak kalau rumah tangga
-- sudah penuh.
create or replace function public.buat_kode_undangan(p_rumah_tangga_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := auth.uid();
  v_jumlah integer;
  v_hex    text;
  v_kode   text;
begin
  if v_uid is null then
    raise exception 'belum_login';
  end if;
  -- Orang yang bukan pembuat (atau bukan anggota sama sekali) mendapat
  -- jawaban yang sama, agar keberadaan rumah tangga lain tidak terbongkar.
  if not private.adalah_pembuat(p_rumah_tangga_id) then
    raise exception 'bukan_pembuat';
  end if;

  -- Kunci baris rumah tangga agar hitungan anggota di bawah akurat.
  perform 1 from public.rumah_tangga where id = p_rumah_tangga_id for update;

  select count(*) into v_jumlah
  from public.anggota_rumah_tangga
  where rumah_tangga_id = p_rumah_tangga_id;

  if v_jumlah >= private.maks_anggota() then
    raise exception 'rumah_tangga_penuh';
  end if;

  -- Membuat 16 karakter acak: gen_random_uuid() memakai pengacak yang aman
  -- (bukan random() biasa). Teks uuid punya 2 posisi yang tidak acak
  -- (posisi 13 = versi, posisi 17 = varian), jadi kita ambil posisi 1-12
  -- dan 21-24 saja. Hasilnya 16 digit heksadesimal = 64 bit acak, yaitu
  -- sekitar 1,8 x 10^19 kemungkinan kode: praktis mustahil ditebak.
  v_hex  := replace(gen_random_uuid()::text, '-', '');
  v_kode := upper(substr(v_hex, 1, 12) || substr(v_hex, 21, 4));

  insert into public.kode_undangan (rumah_tangga_id, kode, dibuat_oleh)
  values (p_rumah_tangga_id, v_kode, v_uid);

  return v_kode;
end;
$$;


-- ---------------------------------------------------------------------
-- 3. gabung_dengan_kode(kode) -> id rumah tangga yang dimasuki
-- ---------------------------------------------------------------------
-- Satu-satunya jalan untuk bergabung. Pengguna TIDAK perlu (dan tidak
-- boleh) membaca tabel kode_undangan: fungsi inilah yang memeriksanya
-- di balik layar lalu hanya menjawab "berhasil" atau alasan penolakan.
-- Catatan: migrasi 4 mengganti bentuk jawaban fungsi ini, dan Postgres tidak
-- mau "create or replace" kalau bentuk jawabannya berbeda. Maka fungsi dihapus
-- dulu supaya menjalankan ulang urutan 1-5 tidak error. (Kalau Anda
-- menjalankan file 3 SENDIRIAN setelah migrasi 4, versi lama ini kembali
-- aktif; jalankan migrasi 4 dan 5 lagi untuk memulihkan versi terbaru.)
drop function if exists public.gabung_dengan_kode(text);

create or replace function public.gabung_dengan_kode(p_kode text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := auth.uid();
  -- Rapikan ketikan pengguna: buang spasi/tanda hubung, jadikan huruf besar.
  -- Jadi "ab12-cd34 ..." dan "AB12CD34..." dianggap sama.
  v_kode   text := upper(regexp_replace(coalesce(p_kode, ''), '[^0-9A-Za-z]', '', 'g'));
  v_baris  public.kode_undangan%rowtype;
  v_jumlah integer;
begin
  if v_uid is null then
    raise exception 'belum_login';
  end if;

  -- Bentuk salah (bukan 16 karakter 0-9/A-F) langsung ditolak.
  if v_kode !~ '^[0-9A-F]{16}$' then
    raise exception 'kode_tidak_valid';
  end if;

  -- Cari kode itu dan KUNCI barisnya: kalau dua orang mengetik kode yang
  -- sama pada detik yang sama, yang kedua menunggu lalu melihat "sudah
  -- dipakai". Itulah yang membuat kode benar-benar sekali pakai.
  select * into v_baris
  from public.kode_undangan
  where kode = v_kode
  for update;

  if not found then
    raise exception 'kode_tidak_valid';
  end if;
  if v_baris.dipakai_pada is not null then
    raise exception 'kode_sudah_dipakai';
  end if;
  if v_baris.kedaluwarsa_pada <= now() then
    raise exception 'kode_kedaluwarsa';
  end if;

  -- Kunci rumah tangganya agar hitungan anggota akurat saat banyak orang
  -- bergabung bersamaan.
  perform 1 from public.rumah_tangga
  where id = v_baris.rumah_tangga_id for update;

  -- Sudah jadi anggota? Beri tahu, dan JANGAN menghanguskan kodenya.
  if exists (
    select 1 from public.anggota_rumah_tangga
    where rumah_tangga_id = v_baris.rumah_tangga_id and user_id = v_uid
  ) then
    raise exception 'sudah_anggota';
  end if;

  select count(*) into v_jumlah
  from public.anggota_rumah_tangga
  where rumah_tangga_id = v_baris.rumah_tangga_id;

  if v_jumlah >= private.maks_anggota() then
    raise exception 'rumah_tangga_penuh';
  end if;

  insert into public.anggota_rumah_tangga (rumah_tangga_id, user_id, peran)
  values (v_baris.rumah_tangga_id, v_uid, 'anggota');

  update public.kode_undangan
  set dipakai_oleh = v_uid, dipakai_pada = now()
  where id = v_baris.id;

  return v_baris.rumah_tangga_id;
end;
$$;


-- ---------------------------------------------------------------------
-- 4. pakai_contoh_kantong(id rumah tangga) -> jumlah kantong dibuat
-- ---------------------------------------------------------------------
-- Mengisi 9 kantong contoh (asumsi gaji UMP Jakarta Rp5.730.000/bulan).
-- Fungsi ini "security invoker" (bawaan): ia berjalan dengan hak
-- pemanggil, jadi RLS tetap menjaga. Pengguna hanya bisa mengisi rumah
-- tangga tempat ia menjadi anggota.
-- Hanya jalan kalau rumah tangga itu BELUM punya kantong, supaya
-- tidak terjadi duplikat kalau tombolnya terpencet dua kali.
-- limit_harian & limit_mingguan untuk kantong variabel dihitung otomatis
-- oleh kolom hitungan di tabel (lihat migrasi 1).
create or replace function public.pakai_contoh_kantong(p_rumah_tangga_id uuid)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_jumlah integer;
begin
  if auth.uid() is null then
    raise exception 'belum_login';
  end if;
  if not private.adalah_anggota(p_rumah_tangga_id) then
    raise exception 'bukan_anggota';
  end if;

  -- Antre untuk rumah tangga ini (dilepas otomatis saat fungsi selesai).
  perform pg_advisory_xact_lock(hashtextextended(p_rumah_tangga_id::text, 0));

  if exists (
    select 1 from public.kantong where rumah_tangga_id = p_rumah_tangga_id
  ) then
    raise exception 'sudah_ada_kantong';
  end if;

  insert into public.kantong
    (rumah_tangga_id, nama, limit_bulanan, variabel, urutan)
  values
    (p_rumah_tangga_id, 'Sewa/kontrakan',               1500000, false, 1),
    (p_rumah_tangga_id, 'Makan dan belanja dapur',      1350000, true,  2),
    (p_rumah_tangga_id, 'Transportasi',                  600000, true,  3),
    (p_rumah_tangga_id, 'Tabungan dan dana darurat',     600000, false, 4),
    (p_rumah_tangga_id, 'Listrik, air, pulsa, internet', 450000, false, 5),
    (p_rumah_tangga_id, 'Hiburan dan jajan',             350000, true,  6),
    (p_rumah_tangga_id, 'Sosial dan zakat',              330000, false, 7),
    (p_rumah_tangga_id, 'Lain-lain dan tak terduga',     300000, false, 8),
    (p_rumah_tangga_id, 'Kesehatan',                     250000, false, 9);

  get diagnostics v_jumlah = row_count;
  return v_jumlah;
end;
$$;


-- ---------------------------------------------------------------------
-- 5. Izin menjalankan fungsi
-- ---------------------------------------------------------------------
-- Bawaan Postgres: SEMUA orang (termasuk pengunjung belum login/anon)
-- boleh menjalankan fungsi baru. Kita cabut, lalu beri hanya ke
-- pengguna yang sudah login.
revoke all on function public.buat_rumah_tangga(text) from public, anon;
revoke all on function public.buat_kode_undangan(uuid) from public, anon;
revoke all on function public.gabung_dengan_kode(text) from public, anon;
revoke all on function public.pakai_contoh_kantong(uuid) from public, anon;

grant execute on function public.buat_rumah_tangga(text) to authenticated;
grant execute on function public.buat_kode_undangan(uuid) to authenticated;
grant execute on function public.gabung_dengan_kode(text) to authenticated;
grant execute on function public.pakai_contoh_kantong(uuid) to authenticated;
