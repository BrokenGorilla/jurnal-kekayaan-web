-- =====================================================================
-- MIGRASI 14: FONDASI IMPOR (Tahap 5, blok 4a)
-- =====================================================================
-- Cara memakai: SQL Editor -> New query -> tempel seluruh isi -> Run.
-- Jalankan SETELAH migrasi 1-9 dan 11-13. Aman dijalankan ulang. Migrasi lama
-- TIDAK diubah. Dibungkus begin/commit: semua berhasil atau tidak sama sekali.
--
-- URUTAN YANG AMAN: jalankan file ini LEBIH DULU, baru pasang versi aplikasi
-- yang memakainya. Migrasi ini hanya MENAMBAH tabel dan satu kolom; aplikasi
-- lama tidak terpengaruh.
--
-- APA INI
--   Dasar untuk memasukkan transaksi dari luar (nanti: dari Google Sheet
--   milik pengguna). Belum ada kode Google di sini. Isinya:
--     1. sumber_email        daftar pengirim yang dipercaya (DANA, OVO, bank)
--     2. aturan_kata_kunci   "kata ini di catatan -> masuk kantong itu"
--     3. transaksi_masuk     KOTAK MASUK: transaksi hasil impor yang belum
--                            punya kantong, menunggu dikategorikan
--     4. transaksi.kunci_impor  sidik jari impor, agar impor ulang tidak
--                            menggandakan data
--     5. impor_transaksi()   satu-satunya jalan memasukkan hasil impor
--     6. kategorikan_masuk() memindahkan satu baris kotak masuk ke transaksi
--
-- KEPUTUSAN PRODUK YANG DITERAPKAN DI SINI
--   * Semua anggota rumah tangga melihat dan mengurus kotak masuk, aturan,
--     dan sumber (sama seperti kantong dan transaksi bersama).
--   * Transaksi hasil impor selalu BERSAMA (pribadi = false). Saklar
--     transaksi pribadi (migrasi 12) tidak disentuh dan tetap tertutup.
--   * Pencatat transaksi yang dikategorikan = anggota yang mengategorikan
--     (penjaga kolom migrasi 7 selalu memakai pengguna yang sedang login).
--   * Pengguna tidak bisa memasukkan baris ke kotak masuk lewat tabel; hanya
--     lewat impor_transaksi(), yang memeriksa semuanya.
--
-- BATAS (dijaga trigger; semuanya per rumah tangga)
--   sumber email 20, aturan kata kunci 100, kotak masuk 300 baris,
--   satu panggilan impor paling banyak 200 baris.
--
-- KETERBATASAN YANG DIKETAHUI
--   Sidik jari hanya hidup selama transaksinya ada. Kalau sebuah transaksi
--   hasil impor DIHAPUS, lalu Sheet yang sama diimpor lagi, baris itu muncul
--   lagi di kotak masuk. Aplikasi menanganinya dengan hanya mengimpor baris
--   yang lebih baru dari impor terakhir.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 0. Batas jumlah baris (satu fungsi untuk tiga tabel)
-- ---------------------------------------------------------------------
-- Dipasang sebagai trigger dengan dua argumen: batas, dan nama galat.
-- Mengikuti pola batasi_jumlah_kantong (migrasi 4): bukan anggota dibiarkan
-- lolos ke RLS supaya galatnya sama dengan penolakan biasa.
create or replace function private.batasi_jumlah_baris()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_maks   integer := tg_argv[0]::integer;
  v_galat  text    := tg_argv[1];
  v_jumlah integer;
begin
  if not private.adalah_anggota(new.rumah_tangga_id) then
    return new;
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended(new.rumah_tangga_id::text || ':' || tg_table_name, 14)
  );

  execute format(
    'select count(*) from public.%I where rumah_tangga_id = $1', tg_table_name
  ) into v_jumlah using new.rumah_tangga_id;

  if v_jumlah >= v_maks then
    raise exception '%', v_galat;
  end if;
  return new;
end;
$$;

revoke all on function private.batasi_jumlah_baris() from public, anon;


-- ---------------------------------------------------------------------
-- 1. Sumber email
-- ---------------------------------------------------------------------
-- `alamat` boleh alamat lengkap ("no-reply@dana.id") atau hanya domain
-- ("dana.id"), selalu huruf kecil. Aplikasi hanya membaca email dari alamat
-- yang terdaftar di sini.
create table if not exists public.sumber_email (
  id uuid primary key default gen_random_uuid(),

  rumah_tangga_id uuid not null
    references public.rumah_tangga (id) on delete cascade,

  nama text not null
    constraint sumber_email_nama_aman
    check (
      char_length(btrim(nama)) between 1 and 40
      and nama !~ '[\u0001-\u001F\u007F-\u009F\u00AD\u061C\u200B-\u200F\u2028\u2029\u202A-\u202E\u2060-\u2064\u2066-\u2069\u3164\uFEFF]'
    ),

  alamat text not null
    constraint sumber_email_alamat_valid
    check (
      char_length(alamat) <= 120
      and alamat = lower(alamat)
      and alamat ~ '^([a-z0-9._%+-]+@)?[a-z0-9-]+(\.[a-z0-9-]+)+$'
    ),

  dibuat_pada timestamptz not null default now(),

  constraint sumber_email_alamat_unik unique (rumah_tangga_id, alamat)
);

drop trigger if exists sumber_email_batas on public.sumber_email;
create trigger sumber_email_batas
  before insert on public.sumber_email
  for each row execute function private.batasi_jumlah_baris(20, 'batas_sumber');


-- ---------------------------------------------------------------------
-- 2. Aturan kata kunci
-- ---------------------------------------------------------------------
-- Kunci gabungan (kantong_id, rumah_tangga_id) -> kantong yang dituju PASTI
-- milik rumah tangga yang sama (indeks unik dari migrasi 7). Kantong dihapus
-- = aturannya ikut hilang.
create table if not exists public.aturan_kata_kunci (
  id uuid primary key default gen_random_uuid(),

  rumah_tangga_id uuid not null
    references public.rumah_tangga (id) on delete cascade,

  kata_kunci text not null
    constraint aturan_kata_kunci_valid
    check (
      char_length(kata_kunci) between 2 and 40
      and kata_kunci = lower(btrim(kata_kunci))
      and kata_kunci !~ '[\u0001-\u001F\u007F-\u009F\u00AD\u061C\u200B-\u200F\u2028\u2029\u202A-\u202E\u2060-\u2064\u2066-\u2069\u3164\uFEFF]'
    ),

  kantong_id uuid not null,

  dibuat_pada timestamptz not null default now(),

  constraint aturan_kata_kunci_unik unique (rumah_tangga_id, kata_kunci),

  constraint aturan_kantong_sama_rumah_tangga
    foreign key (kantong_id, rumah_tangga_id)
    references public.kantong (id, rumah_tangga_id)
    on delete cascade
);

create index if not exists aturan_kata_kunci_kantong_idx
  on public.aturan_kata_kunci (kantong_id);

drop trigger if exists aturan_kata_kunci_batas on public.aturan_kata_kunci;
create trigger aturan_kata_kunci_batas
  before insert on public.aturan_kata_kunci
  for each row execute function private.batasi_jumlah_baris(100, 'batas_aturan');


-- ---------------------------------------------------------------------
-- 3. Kotak masuk transaksi
-- ---------------------------------------------------------------------
-- Aturan nilai (jumlah, tanggal, catatan) SAMA dengan tabel transaksi.
-- `kunci_unik`: sidik jari satu baris impor, dibuat aplikasi (huruf, angka,
-- titik, titik dua, garis bawah, strip; 8-120 karakter).
create table if not exists public.transaksi_masuk (
  id uuid primary key default gen_random_uuid(),

  rumah_tangga_id uuid not null
    references public.rumah_tangga (id) on delete cascade,

  jumlah bigint not null
    constraint transaksi_masuk_jumlah_wajar
    check (jumlah > 0 and jumlah <= 1000000000),

  tanggal date not null
    constraint transaksi_masuk_tanggal_wajar
    check (
      tanggal >= date '2000-01-01'
      and tanggal <= (now() at time zone 'Asia/Jakarta')::date
    ),

  catatan text
    constraint transaksi_masuk_catatan_aman
    check (
      catatan is null
      or (
        char_length(catatan) <= 100
        and btrim(catatan) <> ''
        and catatan !~ '[\u0001-\u001F\u007F-\u009F\u00AD\u061C\u200B-\u200F\u2028\u2029\u202A-\u202E\u2060-\u2064\u2066-\u2069\u3164\uFEFF]'
      )
    ),

  -- Nama sumber ("DANA") sebagai teks tampilan; bukan kunci asing, supaya
  -- menghapus sumber tidak mengubah kotak masuk.
  sumber text
    constraint transaksi_masuk_sumber_aman
    check (
      sumber is null
      or (
        char_length(btrim(sumber)) between 1 and 40
        and sumber !~ '[\u0001-\u001F\u007F-\u009F\u00AD\u061C\u200B-\u200F\u2028\u2029\u202A-\u202E\u2060-\u2064\u2066-\u2069\u3164\uFEFF]'
      )
    ),

  kunci_unik text not null
    constraint transaksi_masuk_kunci_valid
    check (kunci_unik ~ '^[A-Za-z0-9:_.-]{8,120}$'),

  dibuat_pada timestamptz not null default now(),

  constraint transaksi_masuk_kunci_tunggal unique (rumah_tangga_id, kunci_unik)
);

create index if not exists transaksi_masuk_rumah_tangga_idx
  on public.transaksi_masuk (rumah_tangga_id, tanggal desc, dibuat_pada desc);

drop trigger if exists transaksi_masuk_batas on public.transaksi_masuk;
create trigger transaksi_masuk_batas
  before insert on public.transaksi_masuk
  for each row execute function private.batasi_jumlah_baris(300, 'batas_kotak_masuk');


-- ---------------------------------------------------------------------
-- 4. Sidik jari impor di tabel transaksi
-- ---------------------------------------------------------------------
-- Diisi HANYA oleh fungsi di bawah (pengguna tidak diberi izin kolom ini).
alter table public.transaksi
  add column if not exists kunci_impor text;

alter table public.transaksi
  drop constraint if exists transaksi_kunci_impor_valid;
alter table public.transaksi
  add constraint transaksi_kunci_impor_valid
  check (kunci_impor is null or kunci_impor ~ '^[A-Za-z0-9:_.-]{8,120}$');

create unique index if not exists transaksi_kunci_impor_unik
  on public.transaksi (rumah_tangga_id, kunci_impor)
  where kunci_impor is not null;


-- ---------------------------------------------------------------------
-- 5. RLS dan izin (dua gembok, seperti tabel lain)
-- ---------------------------------------------------------------------
alter table public.sumber_email      enable row level security;
alter table public.aturan_kata_kunci enable row level security;
alter table public.transaksi_masuk   enable row level security;

revoke all on table public.sumber_email      from anon, authenticated;
revoke all on table public.aturan_kata_kunci from anon, authenticated;
revoke all on table public.transaksi_masuk   from anon, authenticated;

-- Sumber dan aturan: anggota boleh lihat, tambah, ubah isi, hapus.
-- rumah_tangga_id tidak boleh diubah (tidak ada izin update untuknya).
grant select, delete on public.sumber_email to authenticated;
grant insert (rumah_tangga_id, nama, alamat) on public.sumber_email to authenticated;
grant update (nama, alamat) on public.sumber_email to authenticated;

grant select, delete on public.aturan_kata_kunci to authenticated;
grant insert (rumah_tangga_id, kata_kunci, kantong_id) on public.aturan_kata_kunci to authenticated;
grant update (kata_kunci, kantong_id) on public.aturan_kata_kunci to authenticated;

-- Kotak masuk: lihat, buang, dan koreksi isi (jumlah, tanggal, catatan).
-- TIDAK ada izin insert: baris hanya masuk lewat impor_transaksi().
grant select, delete on public.transaksi_masuk to authenticated;
grant update (jumlah, tanggal, catatan) on public.transaksi_masuk to authenticated;

do $$
declare
  t text;
begin
  foreach t in array array['sumber_email', 'aturan_kata_kunci', 'transaksi_masuk'] loop
    execute format('drop policy if exists %I on public.%I', t || ': anggota boleh lihat', t);
    execute format(
      'create policy %I on public.%I for select to authenticated using (private.adalah_anggota(rumah_tangga_id))',
      t || ': anggota boleh lihat', t);

    execute format('drop policy if exists %I on public.%I', t || ': anggota boleh ubah', t);
    execute format(
      'create policy %I on public.%I for update to authenticated using (private.adalah_anggota(rumah_tangga_id)) with check (private.adalah_anggota(rumah_tangga_id))',
      t || ': anggota boleh ubah', t);

    execute format('drop policy if exists %I on public.%I', t || ': anggota boleh hapus', t);
    execute format(
      'create policy %I on public.%I for delete to authenticated using (private.adalah_anggota(rumah_tangga_id))',
      t || ': anggota boleh hapus', t);
  end loop;
end;
$$;

-- Tambah: hanya sumber dan aturan (kotak masuk sengaja tanpa policy tambah).
drop policy if exists "sumber_email: anggota boleh tambah" on public.sumber_email;
create policy "sumber_email: anggota boleh tambah"
  on public.sumber_email for insert to authenticated
  with check (private.adalah_anggota(rumah_tangga_id));

drop policy if exists "aturan_kata_kunci: anggota boleh tambah" on public.aturan_kata_kunci;
create policy "aturan_kata_kunci: anggota boleh tambah"
  on public.aturan_kata_kunci for insert to authenticated
  with check (private.adalah_anggota(rumah_tangga_id));


-- ---------------------------------------------------------------------
-- 6. impor_transaksi: satu-satunya jalan memasukkan hasil impor
-- ---------------------------------------------------------------------
-- p_baris = larik JSON, satu objek per transaksi:
--   { "kunci": "...", "tanggal": "2026-12-20", "jumlah": 25000,
--     "catatan": "indomaret", "sumber": "DANA", "kantong_id": "<uuid>|null" }
-- Ada kantong_id  -> langsung jadi transaksi bersama.
-- Tanpa kantong_id -> masuk kotak masuk.
-- Sidik jari (kunci) yang sudah ada, di transaksi ataupun di kotak masuk,
-- dilewati (bukan galat), jadi impor ulang aman.
-- SEMUA ATAU TIDAK SAMA SEKALI: satu baris tidak sah membatalkan seluruh
-- panggilan ('baris_tidak_valid'). Aplikasi memeriksa baris lebih dulu; ini
-- penjaga terakhir.
create or replace function public.impor_transaksi(
  p_rumah_tangga_id uuid,
  p_baris jsonb
)
returns table (ke_transaksi integer, ke_kotak_masuk integer, dilewati integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_maks_baris constant integer := 200;
  v_uid     uuid := auth.uid();
  e         jsonb;
  v_kunci   text;
  v_tanggal date;
  v_jumlah  bigint;
  v_catatan text;
  v_sumber  text;
  v_kantong uuid;
  v_ke_t    integer := 0;
  v_ke_k    integer := 0;
  v_lewat   integer := 0;
begin
  if v_uid is null then
    raise exception 'belum_login';
  end if;
  if private.adalah_anonim() then
    raise exception 'akun_anonim';
  end if;
  if not private.adalah_anggota(p_rumah_tangga_id) then
    raise exception 'bukan_anggota';
  end if;
  if p_baris is null or jsonb_typeof(p_baris) <> 'array' then
    raise exception 'baris_tidak_valid';
  end if;
  if jsonb_array_length(p_baris) > c_maks_baris then
    raise exception 'terlalu_banyak_baris';
  end if;

  -- Satu impor per rumah tangga pada satu waktu: dua anggota yang mengimpor
  -- Sheet yang sama bersamaan tidak saling menyalip.
  perform pg_advisory_xact_lock(hashtextextended(p_rumah_tangga_id::text, 14));

  for e in select value from jsonb_array_elements(p_baris) loop
    begin
      if jsonb_typeof(e) <> 'object' then
        raise exception 'baris_tidak_valid';
      end if;

      v_kunci := e ->> 'kunci';
      if jsonb_typeof(e -> 'kunci') is distinct from 'string'
         or v_kunci !~ '^[A-Za-z0-9:_.-]{8,120}$' then
        raise exception 'baris_tidak_valid';
      end if;

      if jsonb_typeof(e -> 'jumlah') is distinct from 'number'
         or (e ->> 'jumlah') !~ '^[0-9]{1,10}$' then
        raise exception 'baris_tidak_valid';
      end if;
      v_jumlah := (e ->> 'jumlah')::bigint;

      if jsonb_typeof(e -> 'tanggal') is distinct from 'string'
         or (e ->> 'tanggal') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
        raise exception 'baris_tidak_valid';
      end if;
      v_tanggal := (e ->> 'tanggal')::date;

      if jsonb_typeof(e -> 'catatan') is null or jsonb_typeof(e -> 'catatan') = 'null' then
        v_catatan := null;
      elsif jsonb_typeof(e -> 'catatan') = 'string' then
        v_catatan := nullif(btrim(e ->> 'catatan'), '');
      else
        raise exception 'baris_tidak_valid';
      end if;

      if jsonb_typeof(e -> 'sumber') is null or jsonb_typeof(e -> 'sumber') = 'null' then
        v_sumber := null;
      elsif jsonb_typeof(e -> 'sumber') = 'string' then
        v_sumber := nullif(btrim(e ->> 'sumber'), '');
      else
        raise exception 'baris_tidak_valid';
      end if;

      if jsonb_typeof(e -> 'kantong_id') is null or jsonb_typeof(e -> 'kantong_id') = 'null' then
        v_kantong := null;
      elsif jsonb_typeof(e -> 'kantong_id') = 'string' then
        v_kantong := (e ->> 'kantong_id')::uuid;
      else
        raise exception 'baris_tidak_valid';
      end if;

      -- Sudah pernah masuk (sebagai transaksi atau di kotak masuk): lewati.
      if exists (
           select 1 from public.transaksi
           where rumah_tangga_id = p_rumah_tangga_id and kunci_impor = v_kunci
         )
         or exists (
           select 1 from public.transaksi_masuk
           where rumah_tangga_id = p_rumah_tangga_id and kunci_unik = v_kunci
         ) then
        v_lewat := v_lewat + 1;
        continue;
      end if;

      if v_kantong is not null then
        if not exists (
          select 1 from public.kantong
          where id = v_kantong and rumah_tangga_id = p_rumah_tangga_id
        ) then
          raise exception 'kantong_tidak_ditemukan';
        end if;
        insert into public.transaksi
          (rumah_tangga_id, kantong_id, jumlah, catatan, tanggal, kunci_impor)
        values
          (p_rumah_tangga_id, v_kantong, v_jumlah, v_catatan, v_tanggal, v_kunci);
        v_ke_t := v_ke_t + 1;
      else
        insert into public.transaksi_masuk
          (rumah_tangga_id, jumlah, tanggal, catatan, sumber, kunci_unik)
        values
          (p_rumah_tangga_id, v_jumlah, v_tanggal, v_catatan, v_sumber, v_kunci);
        v_ke_k := v_ke_k + 1;
      end if;
    exception
      -- Nilai di luar aturan tabel (angka/tanggal/teks tidak sah) -> satu galat
      -- yang sama. Galat lain (batas_transaksi, batas_kotak_masuk, ...) lewat.
      when check_violation
        or invalid_text_representation
        or invalid_datetime_format
        or datetime_field_overflow
        or numeric_value_out_of_range then
        raise exception 'baris_tidak_valid';
    end;
  end loop;

  return query select v_ke_t, v_ke_k, v_lewat;
end;
$$;

revoke all on function public.impor_transaksi(uuid, jsonb) from public, anon;
grant execute on function public.impor_transaksi(uuid, jsonb) to authenticated;


-- ---------------------------------------------------------------------
-- 7. kategorikan_masuk: pindahkan satu baris kotak masuk ke transaksi
-- ---------------------------------------------------------------------
-- Mengembalikan id transaksi baru. Memasukkan transaksi dan menghapus baris
-- kotak masuk terjadi sekaligus (satu transaksi database). Dua anggota yang
-- menekan bersamaan: yang kedua mendapat 'tidak_ditemukan'.
-- Baris yang tidak ada dan baris milik rumah tangga lain dijawab SAMA
-- ('tidak_ditemukan'), jadi id tidak bisa dipakai untuk mengintip.
create or replace function public.kategorikan_masuk(
  p_id uuid,
  p_kantong_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_baris public.transaksi_masuk%rowtype;
  v_baru  uuid;
begin
  if auth.uid() is null then
    raise exception 'belum_login';
  end if;
  if private.adalah_anonim() then
    raise exception 'akun_anonim';
  end if;

  select * into v_baris
  from public.transaksi_masuk
  where id = p_id
  for update;

  if not found or not private.adalah_anggota(v_baris.rumah_tangga_id) then
    raise exception 'tidak_ditemukan';
  end if;

  if p_kantong_id is null or not exists (
    select 1 from public.kantong
    where id = p_kantong_id and rumah_tangga_id = v_baris.rumah_tangga_id
  ) then
    raise exception 'kantong_tidak_ditemukan';
  end if;

  insert into public.transaksi
    (rumah_tangga_id, kantong_id, jumlah, catatan, tanggal, kunci_impor)
  values
    (v_baris.rumah_tangga_id, p_kantong_id, v_baris.jumlah, v_baris.catatan,
     v_baris.tanggal, v_baris.kunci_unik)
  returning id into v_baru;

  delete from public.transaksi_masuk where id = v_baris.id;
  return v_baru;
end;
$$;

revoke all on function public.kategorikan_masuk(uuid, uuid) from public, anon;
grant execute on function public.kategorikan_masuk(uuid, uuid) to authenticated;

notify pgrst, 'reload schema';

commit;
