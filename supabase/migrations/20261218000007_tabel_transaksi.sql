-- =====================================================================
-- MIGRASI 7: TABEL TRANSAKSI (catatan pengeluaran manual)
-- =====================================================================
-- Cara memakai: SQL Editor -> New query -> tempel seluruh isi -> Run.
-- Jalankan SETELAH migrasi 1-6. Aman dijalankan ulang.
--
-- Satu baris `transaksi` = satu pengeluaran yang dicatat anggota rumah
-- tangga: berapa (jumlah), dari kantong mana, kapan (tanggal), catatan
-- singkat, dan SIAPA yang mencatat (dicatat_oleh).
--
-- Seperti tabel lain, tabel ini dijaga dua gembok: GRANT (izin tabel,
-- hanya untuk `authenticated`, tanpa `anon`) dan RLS (izin per baris).
-- Pola policy-nya sama dengan tabel kantong: semua anggota rumah tangga
-- boleh melihat, menambah, mengubah, dan menghapus transaksi rumah
-- tangganya sendiri; orang luar tidak melihat apa pun.
--
-- Isi file ini:
--   1. Syarat tambahan pada tabel kantong (agar bisa "dikunci" ke transaksi)
--   2. Tabel transaksi + aturan data (jumlah, catatan, tanggal)
--   3. RLS, GRANT, dan policy
--   4. Trigger: batas jumlah transaksi, dan penjaga kolom yang tak boleh berubah
--   5. Fungsi daftar_pencatat: nama pencatat tanpa membuka tabel pengguna
--
-- RANCANGAN UNTUK TAHAP 4 ("transaksi pribadi"), BELUM DIBUAT SEKARANG:
--   Nanti cukup (a) menambah kolom `pribadi boolean not null default false`
--   dan (b) mengganti policy "lihat" menjadi:
--     using (private.adalah_anggota(rumah_tangga_id)
--            and (not pribadi or dicatat_oleh = (select auth.uid())))
--   Karena dicatat_oleh sudah terisi otomatis dan TIDAK bisa diubah, dan
--   semua pembacaan lewat RLS (fungsi ringkasan pun berhak-pemanggil),
--   fitur itu tidak perlu mengubah bentuk tabel ini.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Kunci gabungan di tabel kantong
-- ---------------------------------------------------------------------
-- Kita ingin database MENOLAK transaksi yang menunjuk kantong milik
-- rumah tangga lain. Caranya: transaksi menunjuk kantong lewat DUA kolom
-- sekaligus, (kantong_id, rumah_tangga_id), dan keduanya harus cocok
-- dengan satu baris di tabel kantong. Agar bisa ditunjuk begitu, pasangan
-- (id, rumah_tangga_id) di kantong harus "unik". id sudah unik sendirian,
-- jadi pasangan ini otomatis unik; indeks ini hanya "meresmikannya".
create unique index if not exists kantong_id_rumah_tangga_unik
  on public.kantong (id, rumah_tangga_id);


-- ---------------------------------------------------------------------
-- 2. Tabel transaksi
-- ---------------------------------------------------------------------
create table if not exists public.transaksi (
  id uuid primary key default gen_random_uuid(),

  rumah_tangga_id uuid not null
    references public.rumah_tangga (id) on delete cascade,

  kantong_id uuid not null,

  -- Rupiah bulat (bigint), seperti kolom limit di tabel kantong.
  -- Harus lebih dari 0, dan paling besar Rp1.000.000.000 (1 miliar) per
  -- transaksi: cukup untuk pengeluaran rumah tangga wajar, dan menolak
  -- angka ngawur atau salah ketik (mis. tambah nol berlebihan).
  jumlah bigint not null
    constraint transaksi_jumlah_wajar
    check (jumlah > 0 and jumlah <= 1000000000),

  -- Catatan opsional (boleh kosong/NULL), maksimal 100 karakter, tanpa
  -- baris baru, tab, dan karakter tak terlihat (aturan nama kantong, PLUS
  -- lima karakter tambahan: U+2028 pemisah baris, U+2029 pemisah paragraf,
  -- U+061C penanda arah Arab, U+00AD tanda hubung lunak, U+3164 huruf
  -- pengisi Hangul yang tampak seperti spasi). Catatan yang hanya berisi
  -- spasi juga ditolak. Daftar ini HARUS sama dengan catatanValid() di
  -- src/lib/konstanta.ts.
  catatan text
    constraint transaksi_catatan_aman
    check (
      catatan is null
      or (
        char_length(catatan) <= 100
        and btrim(catatan) <> ''
        and catatan !~ '[\u0001-\u001F\u007F-\u009F\u00AD\u061C\u200B-\u200F\u2028\u2029\u202A-\u202E\u2060-\u2064\u2066-\u2069\u3164\uFEFF]'
      )
    ),

  -- Tanggal kejadian (tanggal kalender saja, tanpa jam). Tidak boleh di
  -- masa depan, dan "hari ini" dihitung menurut waktu Jakarta (WIB), bukan
  -- jam server yang memakai UTC. Batas bawah 1 Januari 2000 hanya untuk
  -- menolak tanggal ngawur (mis. tahun 0001).
  -- Catatan teknis: syarat ini memakai jam sekarang. Aman, karena baris
  -- yang lolos hari ini tetap lolos besok (batas atasnya hanya naik).
  tanggal date not null
    constraint transaksi_tanggal_wajar
    check (
      tanggal >= date '2000-01-01'
      and tanggal <= (now() at time zone 'Asia/Jakarta')::date
    ),

  -- Siapa yang mencatat. Diisi OTOMATIS dari pengguna yang sedang login
  -- (lihat bagian 4: trigger memaksanya, dan klien tidak diberi izin
  -- menulis kolom ini). Kalau akun pencatat dihapus, transaksinya tetap
  -- ada (milik rumah tangga) dan kolom ini menjadi kosong.
  dicatat_oleh uuid default auth.uid()
    references auth.users (id) on delete set null,

  dibuat_pada timestamptz not null default now(),

  -- Kunci gabungan dari bagian 1: kantong yang ditunjuk HARUS milik
  -- rumah tangga yang sama. Menghapus kantong ikut menghapus transaksinya.
  constraint transaksi_kantong_sama_rumah_tangga
    foreign key (kantong_id, rumah_tangga_id)
    references public.kantong (id, rumah_tangga_id)
    on delete cascade
);

-- Indeks = "daftar isi" agar daftar terbaru dan hitungan per periode cepat.
create index if not exists transaksi_rumah_tangga_tanggal_idx
  on public.transaksi (rumah_tangga_id, tanggal desc, dibuat_pada desc);
create index if not exists transaksi_kantong_tanggal_idx
  on public.transaksi (kantong_id, tanggal);


-- ---------------------------------------------------------------------
-- 3. RLS, GRANT, dan policy
-- ---------------------------------------------------------------------
-- RLS dinyalakan SEGERA (tanpa policy = tidak ada baris yang terlihat).
alter table public.transaksi enable row level security;

-- Mulai dari nol: cabut semua izin, lalu beri yang perlu saja.
revoke all on table public.transaksi from anon, authenticated;

grant select, delete on public.transaksi to authenticated;
-- INSERT dan UPDATE: kita sebut KOLOM yang boleh disentuh.
--   * dicatat_oleh, id, dibuat_pada TIDAK ada di daftar: pengguna tidak
--     bisa memalsukannya (ditolak "permission denied").
--   * rumah_tangga_id boleh diisi saat INSERT, tetapi TIDAK saat UPDATE:
--     transaksi tidak bisa "dipindahkan" ke rumah tangga lain.
grant insert (rumah_tangga_id, kantong_id, jumlah, catatan, tanggal)
  on public.transaksi to authenticated;
grant update (kantong_id, jumlah, catatan, tanggal)
  on public.transaksi to authenticated;

drop policy if exists "transaksi: anggota boleh lihat" on public.transaksi;
create policy "transaksi: anggota boleh lihat"
  on public.transaksi for select to authenticated
  using (private.adalah_anggota(rumah_tangga_id));

-- Saat menambah: harus anggota rumah tangga itu, dan pencatatnya HARUS
-- diri sendiri (pengecekan kedua; yang pertama ada di trigger).
drop policy if exists "transaksi: anggota boleh tambah" on public.transaksi;
create policy "transaksi: anggota boleh tambah"
  on public.transaksi for insert to authenticated
  with check (
    private.adalah_anggota(rumah_tangga_id)
    and dicatat_oleh = (select auth.uid())
  );

-- Semua anggota boleh mengubah dan menghapus transaksi rumah tangganya
-- (keputusan produk: bukan hanya pencatatnya).
drop policy if exists "transaksi: anggota boleh ubah" on public.transaksi;
create policy "transaksi: anggota boleh ubah"
  on public.transaksi for update to authenticated
  using (private.adalah_anggota(rumah_tangga_id))
  with check (private.adalah_anggota(rumah_tangga_id));

drop policy if exists "transaksi: anggota boleh hapus" on public.transaksi;
create policy "transaksi: anggota boleh hapus"
  on public.transaksi for delete to authenticated
  using (private.adalah_anggota(rumah_tangga_id));


-- ---------------------------------------------------------------------
-- 4a. Trigger: batas jumlah transaksi per rumah tangga (maks 1.000)
-- ---------------------------------------------------------------------
-- Kenapa 1.000? Rumah tangga yang rajin mencatat ± 5-10 pengeluaran per
-- hari, yaitu 150-300 per bulan, jadi 1.000 cukup untuk 3-6 bulan. Itu
-- cukup untuk demo, tetapi kecil bagi database: satu baris ± 150 byte,
-- jadi 1.000 baris ≈ 150 KB per rumah tangga. Bila demo publik diserang
-- skrip, sampahnya terbatas di angka itu (per rumah tangga; jumlah akun
-- dibatasi pengaturan pendaftaran Supabase). Mau lebih besar/kecil? Ganti
-- angka c_maks di bawah, lalu jalankan ulang file ini, dan samakan
-- MAKS_TRANSAKSI di src/lib/konstanta.ts (hanya untuk pesan).
--
-- Seperti trigger batas kantong (migrasi 4): hanya "bekerja" untuk
-- ANGGOTA rumah tangga itu; orang luar dibiarkan lewat dan ditolak RLS.
-- Dengan begitu orang luar tidak bisa mengintip "rumah tangga itu sudah
-- penuh transaksi" lewat pesan galat.
create or replace function private.batasi_jumlah_transaksi()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_maks constant integer := 1000;
  v_jumlah integer;
begin
  if not private.adalah_anggota(new.rumah_tangga_id) then
    return new;  -- bukan anggota: biarkan RLS yang menolak
  end if;

  -- Antre per rumah tangga agar dua penambahan bersamaan tidak lolos
  -- melewati batas.
  perform pg_advisory_xact_lock(hashtextextended(new.rumah_tangga_id::text, 4));

  select count(*) into v_jumlah
  from public.transaksi
  where rumah_tangga_id = new.rumah_tangga_id;

  if v_jumlah >= c_maks then
    raise exception 'batas_transaksi';
  end if;
  return new;
end;
$$;

revoke all on function private.batasi_jumlah_transaksi() from public, anon;

drop trigger if exists transaksi_batas_jumlah on public.transaksi;
create trigger transaksi_batas_jumlah
  before insert on public.transaksi
  for each row execute function private.batasi_jumlah_transaksi();


-- ---------------------------------------------------------------------
-- 4b. Trigger: penjaga kolom (pencatat otomatis, kolom kunci tak berubah)
-- ---------------------------------------------------------------------
-- Ini lapis KEDUA setelah izin kolom di bagian 3, supaya aturannya tetap
-- berlaku walau suatu hari izin kolom tak sengaja dilonggarkan.
--   * Saat INSERT: dicatat_oleh dipaksa = pengguna yang sedang login,
--     apa pun yang dikirim klien.
--   * Saat UPDATE: id, rumah_tangga_id, dibuat_pada, dan dicatat_oleh tidak
--     boleh berubah. Satu pengecualian: dicatat_oleh boleh menjadi KOSONG,
--     karena itulah yang dilakukan database sendiri saat akun pencatat
--     dihapus ("on delete set null" di atas).
-- (Bila dijalankan dari SQL Editor sebagai admin, tidak ada pengguna login,
-- jadi dicatat_oleh dibiarkan seperti yang Anda tulis.)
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
  return new;
end;
$$;

revoke all on function private.jaga_kolom_transaksi() from public, anon;

drop trigger if exists transaksi_jaga_kolom on public.transaksi;
create trigger transaksi_jaga_kolom
  before insert or update on public.transaksi
  for each row execute function private.jaga_kolom_transaksi();


-- ---------------------------------------------------------------------
-- 5. daftar_pencatat(id rumah tangga): nama pencatat tiap anggota
-- ---------------------------------------------------------------------
-- Layar transaksi ingin menulis "dicatat oleh budi". Email ada di tabel
-- pengguna (auth.users) yang TIDAK dibuka ke API. Jadi disediakan fungsi
-- ini: ia hanya mengembalikan (id pengguna, bagian email sebelum "@") untuk
-- ANGGOTA rumah tangga yang SAMA dengan pemanggil. Domain email tidak ikut.
--
-- Fungsi ini "security definer" (jalan dengan hak pemilik, perlu untuk
-- membaca auth.users), karena itu ia WAJIB memeriksa dulu: sudah login,
-- bukan akun anonim, dan anggota rumah tangga itu. Orang luar menerima
-- galat 'bukan_anggota' yang sama, baik rumah tangganya ada maupun tidak.
-- Mantan anggota (sudah dikeluarkan) tidak ikut terdaftar; transaksinya
-- ditampilkan sebagai "mantan anggota".
create or replace function public.daftar_pencatat(p_rumah_tangga_id uuid)
returns table (id_pengguna uuid, nama text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'belum_login';
  end if;
  if private.adalah_anonim() then
    raise exception 'akun_anonim';
  end if;
  if not private.adalah_anggota(p_rumah_tangga_id) then
    raise exception 'bukan_anggota';
  end if;

  return query
    select a.user_id,
           coalesce(nullif(left(split_part(u.email::text, '@', 1), 40), ''), 'anggota')
    from public.anggota_rumah_tangga a
    join auth.users u on u.id = a.user_id
    where a.rumah_tangga_id = p_rumah_tangga_id
    order by a.bergabung_pada, a.user_id;
end;
$$;

revoke all on function public.daftar_pencatat(uuid) from public, anon;
grant execute on function public.daftar_pencatat(uuid) to authenticated;
