-- =====================================================================
-- MIGRASI 9: LAPORAN HARIAN (total per hari per kantong)
-- =====================================================================
-- Cara memakai: SQL Editor -> New query -> tempel seluruh isi -> Run.
-- Jalankan SETELAH migrasi 1-8. Aman dijalankan ulang. Migrasi lama
-- TIDAK diubah.
--
-- Halaman Laporan menampilkan batang per hari, titik di kalender, dan
-- total per kantong untuk satu bulan. Semuanya bersumber dari SATU fungsi
-- ini: jumlah pengeluaran per (tanggal, kantong) dalam rentang tanggal
-- tertentu. Layar tidak perlu mengunduh seluruh transaksi hanya untuk
-- menjumlahkan, dan catatan/pencatat transaksi TIDAK ikut dalam hasil.
--
-- ZONA WAKTU: kolom transaksi.tanggal adalah tanggal kalender biasa (date),
-- jadi menjumlahkannya per tanggal tidak terpengaruh zona waktu. Penentuan
-- "hari ini" dan "awal minggu (Senin)" tetap dilakukan dengan jam WIB di
-- sisi aplikasi (src/lib/laporan.ts), memakai aturan yang sama dengan
-- migrasi 8.
--
-- KEAMANAN (sengaja dibuat membosankan):
--   * "security invoker" (bawaan): berjalan dengan hak PEMANGGIL, jadi RLS
--     tabel transaksi tetap berlaku. Tidak ada security definer.
--   * set search_path = '' : semua nama tabel ditulis lengkap.
--   * Diperiksa di awal: sudah login, bukan akun anonim, dan anggota
--     rumah tangga itu (pola yang sama dengan migrasi 8).
--   * Hanya role "authenticated" yang boleh menjalankan; anon tidak.
--   * Rentang tanggal dibatasi 400 hari agar tidak dipakai membebani
--     database.
--   * SIAP UNTUK TAHAP 4 (transaksi pribadi): fungsi hanya membaca tabel
--     transaksi lewat RLS. Kalau nanti ada transaksi pribadi, cukup policy
--     RLS-nya yang menyembunyikan baris milik orang lain; angka di fungsi
--     ini otomatis ikut. Hasilnya hanya angka (tanggal, kantong, jumlah):
--     catatan dan pencatat tidak pernah keluar dari sini.
-- =====================================================================

create or replace function public.laporan_harian(
  p_rumah_tangga_id uuid,
  p_dari date,
  p_sampai date
)
returns table (
  tanggal date,
  kantong_id uuid,
  jumlah bigint,
  banyak_transaksi integer
)
language plpgsql
stable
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
  if p_dari is null or p_sampai is null
     or p_sampai < p_dari
     or p_sampai - p_dari > 400 then
    raise exception 'rentang_tidak_valid';
  end if;

  return query
    select t.tanggal,
           t.kantong_id,
           sum(t.jumlah)::bigint,
           count(*)::integer
    from public.transaksi t
    where t.rumah_tangga_id = p_rumah_tangga_id
      and t.tanggal >= p_dari
      and t.tanggal <= p_sampai
    group by t.tanggal, t.kantong_id
    order by t.tanggal, t.kantong_id;
end;
$$;

revoke all on function public.laporan_harian(uuid, date, date) from public, anon;
grant execute on function public.laporan_harian(uuid, date, date) to authenticated;
