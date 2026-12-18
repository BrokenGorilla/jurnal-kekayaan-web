-- =====================================================================
-- MIGRASI 5 dari 5: KELOLA ANGGOTA
-- =====================================================================
-- Cara memakai: SQL Editor -> New query -> tempel seluruh isi -> Run.
-- Jalankan SETELAH migrasi 4. Aman dijalankan ulang.
--
-- Dibuat karena pemeriksaan keamanan Pull Request #2 menemukan:
--   * Orang yang sudah terlanjur menjadi anggota TIDAK BISA dikeluarkan
--     (padahal anggota boleh menghapus semua kantong). Kalau kode bocor
--     atau anggota berubah jadi tidak dipercaya, pembuat tak punya jalan.
--   * Kalau akun pembuat dihapus, rumah tangga tidak punya pembuat lagi,
--     sehingga tidak ada yang bisa membuat kode undangan.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. daftar_anggota(id rumah tangga): hanya PEMBUAT yang boleh melihat
-- ---------------------------------------------------------------------
-- Pembuat perlu tahu SIAPA anggotanya (email) untuk memutuskan siapa yang
-- dikeluarkan. Tabel pengguna (auth.users) sengaja tidak dibuka ke API,
-- jadi email hanya bisa diambil lewat fungsi ini, dan hanya oleh pembuat
-- rumah tangga itu, untuk anggota rumah tangganya SENDIRI.
create or replace function public.daftar_anggota(p_rumah_tangga_id uuid)
returns table (
  id_pengguna uuid,
  surel text,
  peran_anggota text,
  waktu_gabung timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'belum_login';
  end if;
  if not private.adalah_pembuat(p_rumah_tangga_id) then
    raise exception 'bukan_pembuat';
  end if;

  return query
    select a.user_id, u.email::text, a.peran, a.bergabung_pada
    from public.anggota_rumah_tangga a
    join auth.users u on u.id = a.user_id
    where a.rumah_tangga_id = p_rumah_tangga_id
    order by a.bergabung_pada, a.user_id;
end;
$$;


-- ---------------------------------------------------------------------
-- 2. keluarkan_anggota(id rumah tangga, id pengguna)
-- ---------------------------------------------------------------------
-- Hanya pembuat. Pembuat tidak bisa mengeluarkan dirinya sendiri
-- (supaya rumah tangga tidak tanpa pembuat). Anggota yang dikeluarkan
-- langsung kehilangan akses ke semua data rumah tangga itu (RLS bergantung
-- pada keanggotaan). Kode undangan yang pernah ia pakai tetap "terpakai".
create or replace function public.keluarkan_anggota(
  p_rumah_tangga_id uuid,
  p_user_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'belum_login';
  end if;
  if not private.adalah_pembuat(p_rumah_tangga_id) then
    raise exception 'bukan_pembuat';
  end if;
  if p_user_id is not distinct from v_uid then
    raise exception 'tidak_bisa_keluarkan_diri';
  end if;

  perform 1 from public.rumah_tangga where id = p_rumah_tangga_id for update;

  delete from public.anggota_rumah_tangga
  where rumah_tangga_id = p_rumah_tangga_id and user_id = p_user_id;

  if not found then
    raise exception 'anggota_tidak_ditemukan';
  end if;
end;
$$;


-- ---------------------------------------------------------------------
-- 3. Pembuat hilang -> angkat anggota tertua jadi pembuat
-- ---------------------------------------------------------------------
-- Trigger: setiap baris anggota berperan 'pembuat' dihapus (mis. karena
-- akunnya dihapus), kalau masih ada anggota lain dan tidak ada pembuat
-- tersisa, anggota yang paling lama bergabung diangkat jadi pembuat.
create or replace function private.angkat_pembuat_baru()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.peran = 'pembuat'
     and not exists (
       select 1 from public.anggota_rumah_tangga a
       where a.rumah_tangga_id = old.rumah_tangga_id and a.peran = 'pembuat'
     )
  then
    update public.anggota_rumah_tangga t
    set peran = 'pembuat'
    where t.rumah_tangga_id = old.rumah_tangga_id
      and t.user_id = (
        select a.user_id
        from public.anggota_rumah_tangga a
        where a.rumah_tangga_id = old.rumah_tangga_id
        order by a.bergabung_pada, a.user_id
        limit 1
      );
  end if;
  return null;
end;
$$;

revoke all on function private.angkat_pembuat_baru() from public, anon;

drop trigger if exists anggota_angkat_pembuat on public.anggota_rumah_tangga;
create trigger anggota_angkat_pembuat
  after delete on public.anggota_rumah_tangga
  for each row execute function private.angkat_pembuat_baru();


-- ---------------------------------------------------------------------
-- 4. Izin menjalankan fungsi
-- ---------------------------------------------------------------------
revoke all on function public.daftar_anggota(uuid) from public, anon;
revoke all on function public.keluarkan_anggota(uuid, uuid) from public, anon;
grant execute on function public.daftar_anggota(uuid) to authenticated;
grant execute on function public.keluarkan_anggota(uuid, uuid) to authenticated;
