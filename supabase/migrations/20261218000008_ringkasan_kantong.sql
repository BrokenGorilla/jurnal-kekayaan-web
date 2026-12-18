-- =====================================================================
-- MIGRASI 8: RINGKASAN PEMAKAIAN KANTONG (harian, mingguan, bulanan)
-- =====================================================================
-- Cara memakai: SQL Editor -> New query -> tempel seluruh isi -> Run.
-- Jalankan SETELAH migrasi 1-7. Aman dijalankan ulang.
--
-- Beranda menampilkan, untuk tiap kantong, berapa yang sudah terpakai hari
-- ini, minggu ini, dan bulan ini. Perhitungan itu dilakukan di database
-- (bukan di aplikasi) supaya: (1) angkanya selalu sama dengan yang dicek
-- oleh uji otomatis, dan (2) zona waktu hanya diatur di SATU tempat.
--
-- ZONA WAKTU: semua periode memakai WIB (Asia/Jakarta, UTC+7), BUKAN jam
-- server. Server Vercel dan database sama-sama berjalan dengan jam UTC;
-- tengah malam WIB (00.00) adalah pukul 17.00 UTC hari sebelumnya. Jadi:
--   hari ini    = tanggal kalender di Jakarta saat ini
--   awal minggu = hari SENIN terakhir (atau hari ini bila hari ini Senin)
--   awal bulan  = tanggal 1 bulan Jakarta saat ini
-- Kolom transaksi.tanggal adalah tanggal kalender biasa (date), jadi
-- membandingkannya dengan batas-batas di atas tidak lagi terpengaruh zona
-- waktu.
--
-- KEAMANAN: kedua fungsi di sini "security invoker" (bawaan Postgres):
-- berjalan dengan hak PEMANGGIL, jadi RLS tetap berlaku di setiap tabel
-- yang dibaca. Selain itu keanggotaan diperiksa eksplisit. Tidak ada
-- "security definer", jadi tidak ada jalan memutar ke data rumah tangga lain.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. private.hitung_ringkasan(id rumah tangga, waktu acuan)
-- ---------------------------------------------------------------------
-- Kenapa ada parameter "waktu acuan"? Supaya uji otomatis bisa berpura-pura
-- "sekarang tepat 23.59.59 WIB hari Minggu" dan memastikan hasilnya benar.
-- Fungsi ini ditaruh di schema "private" (tidak dibuka ke API), jadi
-- aplikasi tidak bisa memalsukan waktu; aplikasi hanya memakai fungsi
-- publik di bawah, yang selalu memakai jam database (now()).
--
-- Jawaban: satu baris per kantong, berurutan seperti di layar:
--   terpakai_* = jumlah transaksi kantong itu pada periodenya.
--   hari_ini / awal_minggu / awal_bulan = batas periode (diulang di tiap
--   baris), supaya layar menulis tanggal yang SAMA dengan yang dihitung.
-- Transaksi bertanggal setelah "hari ini" (menurut waktu acuan) tidak
-- dihitung.
create or replace function private.hitung_ringkasan(
  p_rumah_tangga_id uuid,
  p_sekarang timestamptz
)
returns table (
  kantong_id uuid,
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
  -- "at time zone" mengubah waktu UTC menjadi jam dinding Jakarta;
  -- ::date mengambil tanggalnya saja.
  v_hari   date := (p_sekarang at time zone 'Asia/Jakarta')::date;
  -- isodow: Senin = 1 ... Minggu = 7. Mundur (isodow - 1) hari = Senin.
  v_minggu date := v_hari - (extract(isodow from v_hari)::integer - 1);
  -- date_trunc pada timestamp polos (tanpa zona) agar tidak terpengaruh
  -- pengaturan zona sesi.
  v_bulan  date := date_trunc('month', v_hari::timestamp)::date;
  v_awal   date;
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

  -- Minggu bisa dimulai di bulan sebelumnya, jadi ambil yang lebih awal.
  v_awal := least(v_minggu, v_bulan);

  return query
    select k.id,
           v_hari,
           v_minggu,
           v_bulan,
           coalesce(sum(t.jumlah) filter (where t.tanggal = v_hari), 0)::bigint,
           coalesce(sum(t.jumlah) filter (where t.tanggal >= v_minggu), 0)::bigint,
           coalesce(sum(t.jumlah) filter (where t.tanggal >= v_bulan), 0)::bigint
    from public.kantong k
    left join public.transaksi t
      on t.kantong_id = k.id
     and t.rumah_tangga_id = k.rumah_tangga_id
     and t.tanggal >= v_awal
     and t.tanggal <= v_hari
    where k.rumah_tangga_id = p_rumah_tangga_id
    group by k.id, k.urutan, k.dibuat_pada
    order by k.urutan, k.dibuat_pada;
end;
$$;

revoke all on function private.hitung_ringkasan(uuid, timestamptz) from public, anon;
grant execute on function private.hitung_ringkasan(uuid, timestamptz) to authenticated;


-- ---------------------------------------------------------------------
-- 2. public.ringkasan_kantong(id rumah tangga): yang dipanggil aplikasi
-- ---------------------------------------------------------------------
-- Bungkus tipis: selalu memakai jam database sekarang (now()).
create or replace function public.ringkasan_kantong(p_rumah_tangga_id uuid)
returns table (
  kantong_id uuid,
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
  select * from private.hitung_ringkasan(p_rumah_tangga_id, now());
$$;

revoke all on function public.ringkasan_kantong(uuid) from public, anon;
grant execute on function public.ringkasan_kantong(uuid) to authenticated;
