-- =====================================================================
-- MIGRASI 13: IKON KANTONG DIPILIH PENGGUNA
-- =====================================================================
-- Cara memakai: SQL Editor -> New query -> tempel seluruh isi -> Run.
-- Jalankan SETELAH migrasi 1-9, 11, dan 12. Aman dijalankan ulang. Migrasi
-- lama TIDAK diubah. Dibungkus begin/commit: semua berhasil atau tidak sama
-- sekali. Tidak ada data yang diubah.
--
-- Sebelumnya ikon kantong dihitung dari kata di NAMA kantong (tanpa kolom di
-- database). Sekarang ada kolom `ikon`:
--   * NULL (bawaan)   = otomatis dari nama, persis seperti sebelumnya, jadi
--                       semua kantong lama tampil sama seperti kemarin;
--   * salah satu dari 10 kunci di bawah = pilihan pengguna.
-- Daftar kunci HARUS sama dengan `KunciIkon` di src/lib/tampilan.ts.
--
-- Keamanan (dua gembok, seperti kolom lain di tabel ini):
--   1. Izin kolom: pengguna login boleh mengisi `ikon` saat INSERT dan UPDATE.
--      anon tidak punya izin apa pun (tabel ini tidak pernah diberi ke anon).
--   2. Constraint: nilai di luar daftar ditolak database, bukan hanya form.
--   Policy baris (anggota rumah tangga saja) tidak berubah dan tetap berlaku.
-- =====================================================================

begin;

alter table public.kantong
  add column if not exists ikon text;

-- Constraint diberi nama tetap agar mudah dikenali dan aman diulang.
alter table public.kantong
  drop constraint if exists kantong_ikon_valid;
alter table public.kantong
  add constraint kantong_ikon_valid
  check (ikon is null or ikon in (
    'dapur', 'listrik', 'mobil', 'tameng', 'hati',
    'sehat', 'rumah', 'payung', 'dompet', 'makan'
  ));

grant insert (ikon) on public.kantong to authenticated;
grant update (ikon) on public.kantong to authenticated;

notify pgrst, 'reload schema';

commit;
