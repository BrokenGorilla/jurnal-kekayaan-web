-- =====================================================================
-- MIGRASI 12: KUNCI TRANSAKSI PRIBADI (menutup celah `pribadi = true`)
-- =====================================================================
-- Cara memakai: SQL Editor -> New query -> tempel seluruh isi -> Run.
-- Jalankan SETELAH migrasi 1-9 dan 11. Aman dijalankan ulang. Migrasi lama
-- TIDAK diubah. Dibungkus begin/commit: semua berhasil atau tidak sama sekali.
--
-- MASALAH YANG DITUTUP
--   Migrasi 11 menyiapkan kolom `pribadi`, tetapi aplikasi tidak memakainya.
--   Izin kolomnya tetap diberikan ke pengguna login, jadi orang yang memanggil
--   API Supabase LANGSUNG (di luar aplikasi) bisa membuat transaksi
--   `pribadi = true`: baris itu tersembunyi dari anggota lain dan angkanya
--   tidak ikut terhitung di total aplikasi.
--
-- CARA MENUTUPNYA: SAKLAR DI DATABASE
--   Fungsi `private.pribadi_diizinkan()` menjawab "apakah fitur pribadi
--   dibuka?". Sekarang jawabannya SELALU false. Penjaga kolom transaksi
--   (trigger dari migrasi 7 dan 11) menolak:
--     * INSERT dengan pribadi = true, dan
--     * UPDATE yang mengubah pribadi dari false menjadi true
--   selama saklar itu false. Galatnya: `pribadi_nonaktif`.
--
--   Yang SENGAJA tetap boleh:
--     * pencatat mengubah pribadi dari true menjadi false (membuka kembali
--       baris lama, bila ada);
--     * mengubah kolom lain pada baris yang sudah pribadi;
--     * SQL Editor sebagai admin (tidak ada pengguna login), seperti aturan
--       pencatat di migrasi 7.
--
--   Kenapa saklar, bukan mencabut izin kolom: seluruh mesin pribadi (policy,
--   fungsi agregat, pembersih) dan ujinya tetap utuh. Saat fitur pribadi
--   benar-benar dibangun, cukup SATU migrasi baru yang mengganti isi fungsi
--   saklar ini menjadi true. Tidak ada yang perlu dibangun ulang.
--
-- Isi file ini:
--   1. Fungsi saklar
--   2. Penjaga kolom transaksi (versi baru, menggantikan versi migrasi 11)
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1. Saklar
-- ---------------------------------------------------------------------
-- Tanpa argumen, tanpa membaca tabel: hanya jawaban tetap. Berada di schema
-- "private" (tidak dibuka ke API), dan hanya perlu bisa dipanggil oleh
-- penjaga kolom yang berjalan dengan hak pengguna login.
create or replace function private.pribadi_diizinkan()
returns boolean
language sql
stable
set search_path = ''
as $$
  select false;
$$;

revoke all on function private.pribadi_diizinkan() from public, anon;
grant execute on function private.pribadi_diizinkan() to authenticated;


-- ---------------------------------------------------------------------
-- 2. Penjaga kolom transaksi
-- ---------------------------------------------------------------------
-- Sama persis dengan versi migrasi 11, ditambah pemeriksaan saklar pada dua
-- tempat (INSERT dan UPDATE yang membuat baris menjadi pribadi). Urutan
-- pemeriksaan di UPDATE tetap: "bukan pencatat" ditolak lebih dulu
-- (`kolom_terkunci`), baru saklar (`pribadi_nonaktif`).
create or replace function private.jaga_kolom_transaksi()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then
      new.dicatat_oleh := auth.uid();
      if new.pribadi and not private.pribadi_diizinkan() then
        raise exception 'pribadi_nonaktif';
      end if;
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
     and auth.uid() is not null then
    if old.dicatat_oleh is distinct from auth.uid() then
      raise exception 'kolom_terkunci';
    end if;
    if new.pribadi and not private.pribadi_diizinkan() then
      raise exception 'pribadi_nonaktif';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function private.jaga_kolom_transaksi() from public, anon;
-- (trigger transaksi_jaga_kolom dari migrasi 7 sudah memakai fungsi ini)

notify pgrst, 'reload schema';

commit;
