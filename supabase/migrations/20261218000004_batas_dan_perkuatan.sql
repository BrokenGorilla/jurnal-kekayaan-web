-- =====================================================================
-- MIGRASI 4 dari 5: BATAS JUMLAH & PERKUATAN KEAMANAN
-- =====================================================================
-- Cara memakai: SQL Editor -> New query -> tempel seluruh isi -> Run.
-- Jalankan SETELAH migrasi 1-3. Aman dijalankan ulang.
-- PENTING: jalankan file ini SEBELUM memakai versi aplikasi terbaru,
-- karena fungsi gabung_dengan_kode berubah bentuk (lihat bagian 5).
--
-- Dibuat karena pemeriksaan keamanan Pull Request #2 menemukan:
--   * Satu akun bisa membuat rumah tangga/kode/kantong tanpa batas
--     (bisa memenuhi database).
--   * Menebak kode undangan tidak dibatasi.
--   * Akun "anonim" Supabase (kalau fiturnya menyala) bisa ikut memakai
--     fungsi-fungsi ini.
--   * Nama bisa berisi karakter tak terlihat (untuk menyamar).
--
-- Istilah baru:
--   trigger = fungsi yang dijalankan OTOMATIS database sebelum/sesudah
--             sebuah baris ditambah/diubah/dihapus.
--   advisory lock = "antre per kunci": dua permintaan dengan kunci sama
--             dijalankan bergantian, bukan bersamaan.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Penolakan akun anonim
-- ---------------------------------------------------------------------
-- Supabase punya fitur "Anonymous sign-ins": orang bisa mendapat akun
-- sementara TANPA email. Akun itu berstatus `authenticated` juga. Kalau
-- fitur itu menyala, penyerang bisa membuat akun tanpa batas. Fungsi ini
-- membaca tanda "is_anonymous" di tiket login (JWT) pengguna.
create or replace function private.adalah_anonim()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false);
$$;

revoke all on function private.adalah_anonim() from public, anon;
grant execute on function private.adalah_anonim() to authenticated;


-- ---------------------------------------------------------------------
-- 2. Nama tanpa karakter tak terlihat / kontrol
-- ---------------------------------------------------------------------
-- Sebelumnya hanya spasi biasa yang dibuang. Nama seperti "Rumah<spasi
-- lebar nol>ku" atau yang berisi baris baru lolos dan bisa dipakai
-- menyamar. Aturan ini menolak: karakter kontrol (\u0001-\u001F,
-- \u007F-\u009F), spasi lebar-nol & penanda arah tulisan
-- (\u200B-\u200F, \u202A-\u202E, \u2060-\u2064, \u2066-\u2069), dan BOM
-- (\uFEFF). "not valid" = hanya berlaku untuk data BARU (data lama,
-- kalau ada, dibiarkan agar migrasi tidak gagal).
alter table public.rumah_tangga
  drop constraint if exists rumah_tangga_nama_aman;
alter table public.rumah_tangga
  add constraint rumah_tangga_nama_aman
  check (nama !~ '[\u0001-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]')
  not valid;

alter table public.kantong
  drop constraint if exists kantong_nama_aman;
alter table public.kantong
  add constraint kantong_nama_aman
  check (nama !~ '[\u0001-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]')
  not valid;


-- ---------------------------------------------------------------------
-- 3. Batas jumlah kantong per rumah tangga (maks 50)
-- ---------------------------------------------------------------------
-- Trigger: sebelum sebuah kantong baru ditambah, hitung dulu isinya.
-- Catatan keamanan: untuk INSERT, Postgres menjalankan trigger SEBELUM
-- aturan RLS. Karena itu trigger ini hanya "bekerja" untuk ANGGOTA
-- rumah tangga tsb; orang luar dibiarkan lewat dan akan ditolak oleh RLS.
-- Jadi orang luar tidak bisa memakai trigger ini untuk mengintip
-- ("rumah tangga itu sudah punya 50 kantong").
create or replace function private.batasi_jumlah_kantong()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_maks constant integer := 50;
  v_jumlah integer;
begin
  if not private.adalah_anggota(new.rumah_tangga_id) then
    return new;  -- bukan anggota: biarkan RLS yang menolak
  end if;

  -- Antre per rumah tangga agar dua penambahan bersamaan tidak lolos
  -- melewati batas.
  perform pg_advisory_xact_lock(hashtextextended(new.rumah_tangga_id::text, 1));

  select count(*) into v_jumlah
  from public.kantong
  where rumah_tangga_id = new.rumah_tangga_id;

  if v_jumlah >= c_maks then
    raise exception 'batas_kantong';
  end if;
  return new;
end;
$$;

revoke all on function private.batasi_jumlah_kantong() from public, anon;

drop trigger if exists kantong_batas_jumlah on public.kantong;
create trigger kantong_batas_jumlah
  before insert on public.kantong
  for each row execute function private.batasi_jumlah_kantong();


-- ---------------------------------------------------------------------
-- 4. Catatan percobaan memasukkan kode (untuk membatasi tebakan)
-- ---------------------------------------------------------------------
-- Tabel ini sengaja ditaruh di schema "private" (tidak dibuka ke API),
-- RLS tetap dinyalakan, dan TIDAK ada izin apa pun untuk anon maupun
-- authenticated. Hanya fungsi gabung_dengan_kode (hak pemilik) yang
-- menulis & membacanya.
create table if not exists private.percobaan_gabung (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  waktu timestamptz not null default now()
);

create index if not exists percobaan_gabung_user_waktu_idx
  on private.percobaan_gabung (user_id, waktu desc);

alter table private.percobaan_gabung enable row level security;
revoke all on table private.percobaan_gabung from public, anon, authenticated;


-- ---------------------------------------------------------------------
-- 5. gabung_dengan_kode: sekarang MENGEMBALIKAN status (bukan melempar error)
-- ---------------------------------------------------------------------
-- Kenapa berubah bentuk? Untuk membatasi tebakan, kita harus MENCATAT
-- percobaan yang gagal. Tetapi "raise exception" membatalkan SEMUA yang
-- ditulis fungsi itu, termasuk catatannya. Jadi untuk kegagalan "kode
-- salah/terpakai/kedaluwarsa" fungsi sekarang mengembalikan status dan
-- selesai normal (catatan tersimpan).
--
-- Hasil: satu baris berisi (hasil, id_rumah_tangga).
--   hasil = 'ok' (id_rumah_tangga terisi) atau salah satu dari:
--   kode_tidak_valid | kode_sudah_dipakai | kode_kedaluwarsa |
--   sudah_anggota | rumah_tangga_penuh | terlalu_banyak_percobaan
-- (belum_login dan akun_anonim tetap berupa error.)
--
-- Batas: 10 kegagalan (kode salah/terpakai/kedaluwarsa) per pengguna per
-- 15 menit. Kode berumur panjang 64-bit tetap praktis mustahil ditebak;
-- batas ini menutup sisa kemungkinan dan menahan percobaan beruntun.
drop function if exists public.gabung_dengan_kode(text);

create function public.gabung_dengan_kode(p_kode text)
returns table (hasil text, id_rumah_tangga uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_maks_gagal constant integer := 10;
  c_jendela    constant interval := interval '15 minutes';
  v_uid    uuid := auth.uid();
  v_kode   text := upper(regexp_replace(coalesce(p_kode, ''), '[^0-9A-Za-z]', '', 'g'));
  v_baris  public.kode_undangan%rowtype;
  v_jumlah integer;
  v_gagal  integer;
begin
  if v_uid is null then
    raise exception 'belum_login';
  end if;
  if private.adalah_anonim() then
    raise exception 'akun_anonim';
  end if;

  -- Antre per pengguna, supaya 100 permintaan paralel tidak bisa
  -- sama-sama lolos pemeriksaan batas di bawah.
  perform pg_advisory_xact_lock(hashtextextended(v_uid::text, 3));

  delete from private.percobaan_gabung
  where user_id = v_uid and waktu < now() - interval '1 day';

  select count(*) into v_gagal
  from private.percobaan_gabung
  where user_id = v_uid and waktu > now() - c_jendela;

  if v_gagal >= c_maks_gagal then
    return query select 'terlalu_banyak_percobaan'::text, null::uuid;
    return;
  end if;

  -- Bentuk salah (bukan 16 karakter 0-9/A-F).
  if v_kode !~ '^[0-9A-F]{16}$' then
    insert into private.percobaan_gabung (user_id) values (v_uid);
    return query select 'kode_tidak_valid'::text, null::uuid;
    return;
  end if;

  -- Cari kode & KUNCI barisnya: dua orang dengan kode sama pada detik yang
  -- sama akan antre; yang kedua melihat "sudah dipakai".
  select * into v_baris
  from public.kode_undangan
  where kode = v_kode
  for update;

  if not found then
    insert into private.percobaan_gabung (user_id) values (v_uid);
    return query select 'kode_tidak_valid'::text, null::uuid;
    return;
  end if;
  if v_baris.dipakai_pada is not null then
    insert into private.percobaan_gabung (user_id) values (v_uid);
    return query select 'kode_sudah_dipakai'::text, null::uuid;
    return;
  end if;
  if v_baris.kedaluwarsa_pada <= now() then
    insert into private.percobaan_gabung (user_id) values (v_uid);
    return query select 'kode_kedaluwarsa'::text, null::uuid;
    return;
  end if;

  -- Dari sini kodenya SAH, jadi kegagalan di bawah tidak dicatat sebagai
  -- "tebakan salah".
  perform 1 from public.rumah_tangga
  where id = v_baris.rumah_tangga_id for update;

  if exists (
    select 1 from public.anggota_rumah_tangga a
    where a.rumah_tangga_id = v_baris.rumah_tangga_id and a.user_id = v_uid
  ) then
    return query select 'sudah_anggota'::text, null::uuid;
    return;
  end if;

  select count(*) into v_jumlah
  from public.anggota_rumah_tangga a
  where a.rumah_tangga_id = v_baris.rumah_tangga_id;

  if v_jumlah >= private.maks_anggota() then
    return query select 'rumah_tangga_penuh'::text, null::uuid;
    return;
  end if;

  insert into public.anggota_rumah_tangga (rumah_tangga_id, user_id, peran)
  values (v_baris.rumah_tangga_id, v_uid, 'anggota');

  update public.kode_undangan
  set dipakai_oleh = v_uid, dipakai_pada = now()
  where id = v_baris.id;

  return query select 'ok'::text, v_baris.rumah_tangga_id;
end;
$$;

revoke all on function public.gabung_dengan_kode(text) from public, anon;
grant execute on function public.gabung_dengan_kode(text) to authenticated;


-- ---------------------------------------------------------------------
-- 6. buat_rumah_tangga: tolak anonim, nama aneh, dan batasi jumlah
-- ---------------------------------------------------------------------
-- Batas: satu pengguna maksimal menjadi PEMBUAT 5 rumah tangga.
create or replace function public.buat_rumah_tangga(p_nama text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_maks_dibuat constant integer := 5;
  v_uid    uuid := auth.uid();
  v_nama   text := btrim(coalesce(p_nama, ''));
  v_id     uuid;
  v_dibuat integer;
begin
  if v_uid is null then
    raise exception 'belum_login';
  end if;
  if private.adalah_anonim() then
    raise exception 'akun_anonim';
  end if;
  if char_length(v_nama) < 1 or char_length(v_nama) > 60
     or v_nama ~ '[\u0001-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]' then
    raise exception 'nama_tidak_valid';
  end if;

  -- Antre per pengguna, lalu hitung rumah tangga yang ia buat.
  perform pg_advisory_xact_lock(hashtextextended(v_uid::text, 2));

  select count(*) into v_dibuat
  from public.anggota_rumah_tangga a
  where a.user_id = v_uid and a.peran = 'pembuat';

  if v_dibuat >= c_maks_dibuat then
    raise exception 'batas_rumah_tangga';
  end if;

  insert into public.rumah_tangga (nama, dibuat_oleh)
  values (v_nama, v_uid)
  returning id into v_id;

  insert into public.anggota_rumah_tangga (rumah_tangga_id, user_id, peran)
  values (v_id, v_uid, 'pembuat');

  return v_id;
end;
$$;

revoke all on function public.buat_rumah_tangga(text) from public, anon;
grant execute on function public.buat_rumah_tangga(text) to authenticated;


-- ---------------------------------------------------------------------
-- 7. buat_kode_undangan: batasi kode yang masih aktif (maks 5)
-- ---------------------------------------------------------------------
-- "Aktif" = belum dipakai dan belum kedaluwarsa. Kode lama yang sudah
-- terpakai/kedaluwarsa tidak dihitung.
create or replace function public.buat_kode_undangan(p_rumah_tangga_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_maks_aktif constant integer := 5;
  v_uid    uuid := auth.uid();
  v_jumlah integer;
  v_aktif  integer;
  v_hex    text;
  v_kode   text;
begin
  if v_uid is null then
    raise exception 'belum_login';
  end if;
  if private.adalah_anonim() then
    raise exception 'akun_anonim';
  end if;
  if not private.adalah_pembuat(p_rumah_tangga_id) then
    raise exception 'bukan_pembuat';
  end if;

  perform 1 from public.rumah_tangga where id = p_rumah_tangga_id for update;

  select count(*) into v_jumlah
  from public.anggota_rumah_tangga a
  where a.rumah_tangga_id = p_rumah_tangga_id;

  if v_jumlah >= private.maks_anggota() then
    raise exception 'rumah_tangga_penuh';
  end if;

  select count(*) into v_aktif
  from public.kode_undangan k
  where k.rumah_tangga_id = p_rumah_tangga_id
    and k.dipakai_pada is null
    and k.kedaluwarsa_pada > now();

  if v_aktif >= c_maks_aktif then
    raise exception 'terlalu_banyak_kode';
  end if;

  v_hex  := replace(gen_random_uuid()::text, '-', '');
  v_kode := upper(substr(v_hex, 1, 12) || substr(v_hex, 21, 4));

  insert into public.kode_undangan (rumah_tangga_id, kode, dibuat_oleh)
  values (p_rumah_tangga_id, v_kode, v_uid);

  return v_kode;
end;
$$;

revoke all on function public.buat_kode_undangan(uuid) from public, anon;
grant execute on function public.buat_kode_undangan(uuid) to authenticated;
