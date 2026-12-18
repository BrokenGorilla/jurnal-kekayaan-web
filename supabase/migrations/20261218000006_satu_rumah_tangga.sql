-- =====================================================================
-- MIGRASI 6: SATU PENGGUNA, SATU RUMAH TANGGA
-- =====================================================================
-- Cara memakai: SQL Editor -> New query -> tempel seluruh isi -> Run.
-- Jalankan SETELAH migrasi 1-5. Aman dijalankan ulang.
-- PENTING: jalankan file ini SEBELUM memakai versi aplikasi Tahap 3.
--
-- SEMUA ATAU TIDAK SAMA SEKALI: isi file ini dibungkus "begin; ... commit;"
-- (satu transaksi database). Artinya kalau ada satu langkah yang gagal,
-- terutama pemeriksaan data lama di langkah 1, SEMUA perubahan dibatalkan
-- otomatis: tidak ada indeks yang terbuang dan tidak ada fungsi yang
-- terganti setengah jalan. Kalau setelah galat Anda melihat pesan
-- "current transaction is aborted", ketik dan jalankan:  rollback;
--
-- Aturan baru: satu akun hanya boleh menjadi anggota SATU rumah tangga.
-- Alasannya: Tahap 3 menampilkan transaksi dan sisa limit per rumah
-- tangga; kalau satu akun bisa ada di banyak rumah tangga, layar jadi
-- membingungkan dan pembatasan "rumah tangga mana yang sedang dibuka"
-- menambah celah salah pakai. Akun yang dikeluarkan dari rumah tangga
-- bebas membuat atau bergabung lagi.
--
-- File ini melakukan 5 hal (di dalam satu begin ... commit):
--   1. MEMERIKSA data lama. Kalau ada akun yang sudah di lebih dari satu
--      rumah tangga, file ini BERHENTI dengan pesan jelas dan TIDAK
--      menghapus apa pun. Anda yang memutuskan data mana yang dibuang.
--   2. Memasang aturan "unik" pada kolom user_id (gembok terakhir di
--      database, tidak bisa dilewati kode mana pun).
--   3. Membuang indeks lama yang jadi mubazir.
--   4. Mengganti buat_rumah_tangga (tolak bila sudah punya rumah tangga;
--      batas "maks 5 rumah tangga" dihapus karena tidak relevan lagi).
--   5. Mengganti gabung_dengan_kode (hasil baru: sudah_punya_rumah_tangga).
--
-- Istilah:
--   unique index = aturan database "nilai di kolom ini tidak boleh kembar".
--                  Kalau ada yang mencoba menambah nilai kembar, ditolak.
-- =====================================================================


begin;


-- ---------------------------------------------------------------------
-- 1. Periksa data lama (JANGAN menghapus apa pun otomatis)
-- ---------------------------------------------------------------------
-- Blok "do" = potongan program kecil yang dijalankan sekali. Kalau ada
-- pengguna dengan lebih dari satu baris di anggota_rumah_tangga, kita
-- "raise exception" = hentikan file ini dan tampilkan pesan. Karena seluruh
-- file dibungkus begin ... commit, galat di sini membatalkan SEMUANYA:
-- langkah 3 (membuang indeks lama) dan langkah 4-5 (mengganti fungsi) tidak
-- akan berjalan, dan tidak ada perubahan yang tersisa.
do $periksa$
declare
  v_jumlah integer;
  v_contoh text;
begin
  select count(*) into v_jumlah
  from (
    select a.user_id
    from public.anggota_rumah_tangga a
    group by a.user_id
    having count(*) > 1
  ) s;

  if v_jumlah > 0 then
    select string_agg(s.user_id::text, ', ') into v_contoh
    from (
      select a.user_id
      from public.anggota_rumah_tangga a
      group by a.user_id
      having count(*) > 1
      order by a.user_id
      limit 10
    ) s;

    raise exception
      E'MIGRASI 6 DIBATALKAN, tidak ada data yang diubah.\n'
      'Ada % akun yang masih menjadi anggota LEBIH DARI SATU rumah tangga '
      '(aturan baru: hanya satu). Contoh id akun (maks 10): %\n'
      'Yang harus Anda lakukan: keluarkan akun itu dari rumah tangga yang tidak '
      'dipakai (lewat halaman "Undang anggota", atau lihat panduan di '
      'docs/UJI_PRIVASI.md bagian "Jika migrasi 6 gagal"), lalu jalankan file ini lagi.',
      v_jumlah, v_contoh;
  end if;
end;
$periksa$;


-- ---------------------------------------------------------------------
-- 2. Satu pengguna = satu baris keanggotaan
-- ---------------------------------------------------------------------
-- Primary key lama (rumah_tangga_id, user_id) hanya mencegah orang yang
-- sama masuk DUA KALI ke rumah tangga yang SAMA. Indeks unik ini lebih
-- ketat: satu user_id hanya boleh muncul sekali di seluruh tabel.
-- (Kalau di antara pemeriksaan di atas dan baris ini ada yang bergabung
-- sampai dobel, perintah ini gagal dengan sendirinya, dan karena ada
-- begin ... commit, perubahan lain di file ini ikut dibatalkan: tetap aman.)
create unique index if not exists anggota_satu_rumah_tangga
  on public.anggota_rumah_tangga (user_id);


-- ---------------------------------------------------------------------
-- 3. Indeks lama jadi mubazir
-- ---------------------------------------------------------------------
-- Migrasi 1 membuat indeks biasa pada user_id untuk mempercepat pencarian.
-- Indeks unik di atas sudah melayani pencarian yang sama, jadi indeks lama
-- dibuang agar database tidak menjaga dua indeks yang sama.
drop index if exists public.anggota_rumah_tangga_user_idx;


-- ---------------------------------------------------------------------
-- 4. buat_rumah_tangga: tolak kalau sudah punya rumah tangga
-- ---------------------------------------------------------------------
-- Batas lama "maks 5 rumah tangga per pembuat" (batas_rumah_tangga)
-- dihapus: satu akun kini hanya bisa punya satu, jadi batas itu tak
-- mungkin tercapai.
--
-- Kunci antre (advisory lock, nomor 2) sengaja SAMA dengan yang dipakai
-- gabung_dengan_kode di bawah. Jadi kalau seseorang menekan "Buat" dan
-- "Gabung" pada detik yang sama, keduanya antre, bukan saling menyerobot.
create or replace function public.buat_rumah_tangga(p_nama text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := auth.uid();
  v_nama   text := btrim(coalesce(p_nama, ''));
  v_id     uuid;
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

  perform pg_advisory_xact_lock(hashtextextended(v_uid::text, 2));

  if exists (
    select 1 from public.anggota_rumah_tangga a where a.user_id = v_uid
  ) then
    raise exception 'sudah_punya_rumah_tangga';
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
-- 5. gabung_dengan_kode: hasil baru "sudah_punya_rumah_tangga"
-- ---------------------------------------------------------------------
-- Sama seperti migrasi 4 (jawabannya satu baris: hasil, id_rumah_tangga),
-- ditambah satu pemeriksaan setelah kodenya terbukti SAH:
--   - sudah anggota rumah tangga YANG SAMA -> sudah_anggota (seperti dulu)
--   - sudah anggota rumah tangga LAIN      -> sudah_punya_rumah_tangga (baru)
-- Dua-duanya TIDAK menghanguskan kode dan tidak dihitung sebagai tebakan
-- salah. Bentuk jawaban tidak berubah, jadi "create or replace" cukup.
create or replace function public.gabung_dengan_kode(p_kode text)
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

  -- Antre per pengguna untuk membatasi tebakan (nomor 3, seperti migrasi 4).
  perform pg_advisory_xact_lock(hashtextextended(v_uid::text, 3));
  -- Antre per pengguna untuk keanggotaan (nomor 2, sama dengan buat_rumah_tangga).
  perform pg_advisory_xact_lock(hashtextextended(v_uid::text, 2));

  delete from private.percobaan_gabung
  where user_id = v_uid and waktu < now() - interval '1 day';

  select count(*) into v_gagal
  from private.percobaan_gabung
  where user_id = v_uid and waktu > now() - c_jendela;

  if v_gagal >= c_maks_gagal then
    return query select 'terlalu_banyak_percobaan'::text, null::uuid;
    return;
  end if;

  if v_kode !~ '^[0-9A-F]{16}$' then
    insert into private.percobaan_gabung (user_id) values (v_uid);
    return query select 'kode_tidak_valid'::text, null::uuid;
    return;
  end if;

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

  -- Dari sini kodenya SAH: penolakan di bawah tidak dicatat sebagai tebakan
  -- salah dan tidak menghanguskan kode.
  perform 1 from public.rumah_tangga
  where id = v_baris.rumah_tangga_id for update;

  if exists (
    select 1 from public.anggota_rumah_tangga a
    where a.rumah_tangga_id = v_baris.rumah_tangga_id and a.user_id = v_uid
  ) then
    return query select 'sudah_anggota'::text, null::uuid;
    return;
  end if;

  if exists (
    select 1 from public.anggota_rumah_tangga a where a.user_id = v_uid
  ) then
    return query select 'sudah_punya_rumah_tangga'::text, null::uuid;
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

commit;
