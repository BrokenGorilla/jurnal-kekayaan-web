-- =====================================================================
-- UJI PRIVASI OTOMATIS (jalankan SETELAH migrasi 1 sampai 6)
-- =====================================================================
-- Cara memakai: SQL Editor -> New query -> tempel SELURUH isi file ini
-- -> Run.
--
-- Apa yang terjadi:
--   1. Skrip membuat 7 pengguna PALSU (A sampai G) dan beberapa rumah
--      tangga, lalu "menyamar" jadi tiap pengguna untuk mencoba hal-hal
--      yang SEHARUSNYA berhasil dan yang SEHARUSNYA ditolak.
--   2. Di akhir, skrip SENGAJA berhenti dengan sebuah ERROR yang isinya
--      laporan hasil uji. Itu NORMAL, bukan kerusakan: error itu membuat
--      Postgres membatalkan SEMUA data uji, jadi database Anda bersih
--      kembali dan tidak ada pengguna palsu yang tertinggal.
--   3. Baca laporan di pesan error. Baris pertamanya berbunyi
--      "SEMUA ... UJI LULUS" kalau aman, atau "ADA ... UJI GAGAL".
--      Baris yang diawali [GAGAL] menunjukkan apa yang bermasalah.
--
-- Skrip ini tidak mengubah data asli Anda dan tidak memakai kunci
-- service_role.
-- =====================================================================


-- Fungsi pembantu SEMENTARA (hilang sendiri saat sesi selesai).
-- coba(): jalankan satu perintah SQL sambil menyamar jadi pengguna/role
-- tertentu, lalu kembalikan hasilnya sebagai teks:
--   'OK:<hasil>'                      kalau berhasil
--   'ERR:<kode error>:<pesan error>'  kalau ditolak
create or replace function pg_temp.coba(p_uid uuid, p_role text, p_sql text, p_klaim text default '')
returns text
language plpgsql
as $$
declare
  v_hasil text;
begin
  begin
    execute format('set local role %I', p_role);
    -- Beginilah Supabase memberi tahu database "siapa yang sedang login".
    perform set_config('request.jwt.claim.sub', coalesce(p_uid::text, ''), true);
    -- Klaim tambahan di tiket login (mis. is_anonymous). Kosong = tidak ada.
    perform set_config('request.jwt.claims', coalesce(p_klaim, ''), true);
    execute p_sql into v_hasil;
    execute 'reset role';
    perform set_config('request.jwt.claim.sub', '', true);
    perform set_config('request.jwt.claims', '', true);
    return 'OK:' || coalesce(v_hasil, 'NULL');
  exception when others then
    execute 'reset role';
    return 'ERR:' || sqlstate || ':' || sqlerrm;
  end;
end;
$$;

-- sql_gabung(): perintah untuk memanggil gabung_dengan_kode. Fungsi itu
-- mengembalikan (hasil, id_rumah_tangga); kita ubah jadi teks 'hasil:id'.
create or replace function pg_temp.sql_gabung(p_kode text)
returns text
language sql
as $$
  select format('select g.hasil || '':'' || coalesce(g.id_rumah_tangga::text, '''') from public.gabung_dengan_kode(%L) g', p_kode);
$$;

-- baris(): satu baris laporan.
create or replace function pg_temp.baris(p_ok boolean, p_judul text, p_hasil text)
returns text
language sql
as $$
  select case when p_ok then '[LULUS] ' else '[GAGAL] ' end || p_judul
    || case when p_ok then '' else E'\n          hasil sebenarnya: ' || p_hasil end
    || E'\n';
$$;


do $uji$
declare
  -- Tujuh pengguna palsu.
  v_a uuid := gen_random_uuid();  -- pembuat rumah tangga A
  v_b uuid := gen_random_uuid();  -- pembuat rumah tangga B
  v_c uuid := gen_random_uuid();  -- belum punya rumah tangga
  v_d uuid := gen_random_uuid();
  v_e uuid := gen_random_uuid();
  v_f uuid := gen_random_uuid();
  v_g uuid := gen_random_uuid();  -- bergabung ke rumah tangga A (pengganti B)
  v_rt_a uuid;
  v_rt_b uuid;
  v_kode_a1 text;  -- dipakai C
  v_kode_a2 text;  -- dibuat lalu dibuat kedaluwarsa
  v_kode_ab text;  -- ditolak untuk B (sudah punya rumah tangga), lalu dipakai G
  v_kode_a3 text;  -- dipakai D, diketik huruf kecil dengan tanda hubung
  v_kode_a4 text;  -- ditolak karena rumah tangga penuh
  v_kode_b1 text;
  v_kantong_b uuid;
  v_kantong_a uuid;
  v_lap text := '';
  v_judul text;
  r text;
  v_gagal integer;
  v_total integer;
  v_n integer;
  v_x text;
  v_i integer;
  v_ok integer;
begin
  -- ---------- Persiapan (dijalankan sebagai admin database) ----------
  insert into auth.users (id, email) values
    (v_a, 'uji-a@uji.invalid'), (v_b, 'uji-b@uji.invalid'),
    (v_c, 'uji-c@uji.invalid'), (v_d, 'uji-d@uji.invalid'),
    (v_e, 'uji-e@uji.invalid'), (v_f, 'uji-f@uji.invalid'),
    (v_g, 'uji-g@uji.invalid');

  r := pg_temp.coba(v_a, 'authenticated', $q$select public.buat_rumah_tangga('Keluarga A')::text$q$);
  if left(r, 3) <> 'OK:' then raise exception 'Persiapan gagal (buat RT A): %', r; end if;
  v_rt_a := substr(r, 4)::uuid;

  r := pg_temp.coba(v_b, 'authenticated', $q$select public.buat_rumah_tangga('Keluarga B')::text$q$);
  if left(r, 3) <> 'OK:' then raise exception 'Persiapan gagal (buat RT B): %', r; end if;
  v_rt_b := substr(r, 4)::uuid;

  -- =================================================================
  v_lap := v_lap || E'\n== 1. Pembuatan rumah tangga & kantong contoh ==\n';
  -- =================================================================
  r := pg_temp.coba(v_a, 'authenticated', 'select count(*)::text from public.anggota_rumah_tangga where peran = ''pembuat''');
  v_lap := v_lap || pg_temp.baris(r = 'OK:1', 'Pembuat otomatis tercatat sebagai anggota berperan "pembuat"', r);

  r := pg_temp.coba(v_a, 'authenticated', 'select public.buat_rumah_tangga(''   '')::text');
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:nama_tidak_valid', 'Nama rumah tangga kosong ditolak', r);

  r := pg_temp.coba(v_a, 'authenticated', format('select public.pakai_contoh_kantong(%L)::text', v_rt_a));
  v_lap := v_lap || pg_temp.baris(r = 'OK:9', 'A membuat 9 kantong contoh di rumah tangganya', r);

  r := pg_temp.coba(v_b, 'authenticated', format('select public.pakai_contoh_kantong(%L)::text', v_rt_b));
  v_lap := v_lap || pg_temp.baris(r = 'OK:9', 'B membuat 9 kantong contoh di rumah tangganya', r);

  r := pg_temp.coba(v_a, 'authenticated', format('select public.pakai_contoh_kantong(%L)::text', v_rt_a));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:sudah_ada_kantong', 'Tombol contoh ditekan dua kali: tidak menggandakan kantong', r);

  r := pg_temp.coba(v_a, 'authenticated', 'select (sum(limit_bulanan))::text from public.kantong');
  v_lap := v_lap || pg_temp.baris(r = 'OK:5730000', 'Total limit bulanan contoh = Rp5.730.000', r);

  r := pg_temp.coba(v_a, 'authenticated', $q$
    select string_agg(nama || '=' || limit_harian || '/' || limit_mingguan, '; ' order by urutan)
    from public.kantong where variabel$q$);
  v_lap := v_lap || pg_temp.baris(
    r = 'OK:Makan dan belanja dapur=45000/315000; Transportasi=20000/140000; Hiburan dan jajan=11667/81667',
    'Limit harian/mingguan kantong variabel benar (bulanan/30 dan bulanan*7/30)', r);

  r := pg_temp.coba(v_a, 'authenticated', 'select count(*)::text from public.kantong where not variabel and (limit_harian is not null or limit_mingguan is not null)');
  v_lap := v_lap || pg_temp.baris(r = 'OK:0', 'Kantong non-variabel tidak punya limit harian/mingguan', r);

  -- =================================================================
  v_lap := v_lap || E'\n== 2. PRIVASI: dua rumah tangga tidak saling melihat ==\n';
  -- =================================================================
  select id into v_kantong_b from public.kantong where rumah_tangga_id = v_rt_b limit 1;
  select id into v_kantong_a from public.kantong where rumah_tangga_id = v_rt_a limit 1;

  r := pg_temp.coba(v_a, 'authenticated', 'select count(*)::text from public.rumah_tangga');
  v_lap := v_lap || pg_temp.baris(r = 'OK:1', 'A hanya melihat 1 rumah tangga (miliknya)', r);

  r := pg_temp.coba(v_a, 'authenticated', format('select count(*)::text from public.rumah_tangga where id = %L', v_rt_b));
  v_lap := v_lap || pg_temp.baris(r = 'OK:0', 'A tidak bisa melihat rumah tangga B, walau tahu id-nya', r);

  r := pg_temp.coba(v_a, 'authenticated', 'select count(*)::text from public.kantong');
  v_lap := v_lap || pg_temp.baris(r = 'OK:9', 'A hanya melihat 9 kantong (milik rumah tangganya)', r);

  r := pg_temp.coba(v_a, 'authenticated', format('select count(*)::text from public.kantong where rumah_tangga_id = %L', v_rt_b));
  v_lap := v_lap || pg_temp.baris(r = 'OK:0', 'A tidak melihat kantong rumah tangga B', r);

  r := pg_temp.coba(v_a, 'authenticated', format('select count(*)::text from public.anggota_rumah_tangga where rumah_tangga_id = %L', v_rt_b));
  v_lap := v_lap || pg_temp.baris(r = 'OK:0', 'A tidak melihat daftar anggota rumah tangga B', r);

  r := pg_temp.coba(v_b, 'authenticated', 'select count(*)::text from public.kantong');
  v_lap := v_lap || pg_temp.baris(r = 'OK:9', 'B hanya melihat kantong rumah tangganya sendiri', r);

  r := pg_temp.coba(v_a, 'authenticated', format('select count(*)::text from public.rumah_tangga where id = %L', v_rt_a));
  v_lap := v_lap || pg_temp.baris(r = 'OK:1', 'A tetap bisa melihat rumah tangganya sendiri', r);

  r := pg_temp.coba(v_a, 'authenticated', format($q$
    insert into public.kantong (rumah_tangga_id, nama, limit_bulanan) values (%L, 'Titipan A', 1000)$q$, v_rt_b));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:42501:', 'A tidak bisa MENAMBAH kantong ke rumah tangga B', r);

  r := pg_temp.coba(v_a, 'authenticated', format($q$
    with x as (update public.kantong set nama = 'Diretas' where id = %L returning 1) select count(*)::text from x$q$, v_kantong_b));
  v_lap := v_lap || pg_temp.baris(r = 'OK:0', 'A tidak bisa MENGUBAH kantong B (0 baris terubah)', r);

  r := pg_temp.coba(v_a, 'authenticated', format($q$
    with x as (delete from public.kantong where id = %L returning 1) select count(*)::text from x$q$, v_kantong_b));
  v_lap := v_lap || pg_temp.baris(r = 'OK:0', 'A tidak bisa MENGHAPUS kantong B (0 baris terhapus)', r);

  r := pg_temp.coba(v_a, 'authenticated', format($q$
    with x as (update public.kantong set rumah_tangga_id = %L where id = %L returning 1) select count(*)::text from x$q$, v_rt_b, v_kantong_a));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:42501:', 'A tidak bisa "memindahkan" kantongnya ke rumah tangga B', r);

  r := pg_temp.coba(v_a, 'authenticated', format($q$
    with x as (insert into public.anggota_rumah_tangga (rumah_tangga_id, user_id) values (%L, %L) returning 1) select count(*)::text from x$q$, v_rt_b, v_a));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:42501:', 'A tidak bisa memasukkan dirinya sendiri ke rumah tangga B', r);

  r := pg_temp.coba(v_a, 'authenticated', $q$
    with x as (insert into public.rumah_tangga (nama) values ('Langsung') returning 1) select count(*)::text from x$q$);
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:42501:', 'Rumah tangga tidak bisa dibuat langsung lewat tabel (harus lewat fungsi)', r);

  r := pg_temp.coba(v_a, 'authenticated', $q$
    with x as (insert into public.kode_undangan (rumah_tangga_id, kode) values (gen_random_uuid(), 'AAAAAAAAAAAAAAAA') returning 1) select count(*)::text from x$q$);
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:42501:', 'Kode undangan tidak bisa dibuat langsung lewat tabel', r);

  r := pg_temp.coba(v_c, 'authenticated', 'select (select count(*) from public.rumah_tangga) || ''/'' || (select count(*) from public.kantong) || ''/'' || (select count(*) from public.anggota_rumah_tangga) || ''/'' || (select count(*) from public.kode_undangan)');
  v_lap := v_lap || pg_temp.baris(r = 'OK:0/0/0/0', 'C (belum punya rumah tangga) tidak melihat satu baris pun di keempat tabel', r);

  r := pg_temp.coba(v_c, 'authenticated', format('select public.pakai_contoh_kantong(%L)::text', v_rt_a));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:bukan_anggota', 'C tidak bisa mengisi kantong contoh di rumah tangga A', r);

  -- =================================================================
  v_lap := v_lap || E'\n== 3. PRIVASI: kode undangan ==\n';
  -- =================================================================
  r := pg_temp.coba(v_a, 'authenticated', format('select public.buat_kode_undangan(%L)', v_rt_a));
  if left(r, 3) <> 'OK:' then raise exception 'Persiapan gagal (kode a1): %', r; end if;
  v_kode_a1 := substr(r, 4);
  v_lap := v_lap || pg_temp.baris(v_kode_a1 ~ '^[0-9A-F]{16}$', 'Pembuat A berhasil membuat kode (16 karakter 0-9/A-F)', v_kode_a1);

  r := pg_temp.coba(v_b, 'authenticated', format('select public.buat_kode_undangan(%L)', v_rt_b));
  v_kode_b1 := substr(r, 4);

  r := pg_temp.coba(v_a, 'authenticated', 'select count(*)::text from public.kode_undangan');
  v_lap := v_lap || pg_temp.baris(r = 'OK:1', 'A hanya melihat kode milik rumah tangganya (1), bukan kode B', r);

  r := pg_temp.coba(v_a, 'authenticated', format('select count(*)::text from public.kode_undangan where kode = %L', v_kode_b1));
  v_lap := v_lap || pg_temp.baris(r = 'OK:0', 'A tidak bisa menemukan kode B lewat tabel', r);

  r := pg_temp.coba(v_a, 'authenticated', format('select public.buat_kode_undangan(%L)', v_rt_b));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:bukan_pembuat', 'A tidak bisa membuat kode untuk rumah tangga B', r);

  r := pg_temp.coba(v_c, 'authenticated', format('select public.buat_kode_undangan(%L)', v_rt_a));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:bukan_pembuat', 'Orang luar (C) tidak bisa membuat kode untuk rumah tangga A', r);

  r := pg_temp.coba(v_c, 'authenticated', pg_temp.sql_gabung(v_kode_a1));
  v_lap := v_lap || pg_temp.baris(r = 'OK:ok:' || v_rt_a, 'C bergabung ke rumah tangga A dengan kode yang sah', r);

  r := pg_temp.coba(v_c, 'authenticated', 'select count(*)::text from public.kode_undangan');
  v_lap := v_lap || pg_temp.baris(r = 'OK:0', 'Anggota biasa (C) tidak bisa melihat daftar kode undangan', r);

  r := pg_temp.coba(v_c, 'authenticated', format('select public.buat_kode_undangan(%L)', v_rt_a));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:bukan_pembuat', 'Anggota biasa (C) tidak bisa membuat kode', r);

  r := pg_temp.coba(v_c, 'authenticated', 'select count(*)::text from public.kantong');
  v_lap := v_lap || pg_temp.baris(r = 'OK:9', 'Setelah bergabung, C melihat 9 kantong rumah tangga A', r);

  r := pg_temp.coba(v_c, 'authenticated', format($q$
    with x as (update public.kantong set limit_bulanan = 1600000 where id = %L returning 1) select count(*)::text from x$q$, v_kantong_a));
  v_lap := v_lap || pg_temp.baris(r = 'OK:1', 'Anggota biasa (C) boleh mengubah kantong rumah tangganya', r);

  r := pg_temp.coba(v_d, 'authenticated', pg_temp.sql_gabung(v_kode_a1));
  v_lap := v_lap || pg_temp.baris(r = 'OK:kode_sudah_dipakai:', 'KODE SUDAH DIPAKAI ditolak', r);

  r := pg_temp.coba(v_a, 'authenticated', format('select public.buat_kode_undangan(%L)', v_rt_a));
  v_kode_a2 := substr(r, 4);
  update public.kode_undangan set kedaluwarsa_pada = now() - interval '1 minute' where kode = v_kode_a2;
  r := pg_temp.coba(v_d, 'authenticated', pg_temp.sql_gabung(v_kode_a2));
  v_lap := v_lap || pg_temp.baris(r = 'OK:kode_kedaluwarsa:', 'KODE KEDALUWARSA ditolak', r);

  select (kedaluwarsa_pada - dibuat_pada) = interval '7 days' into v_judul from public.kode_undangan where kode = v_kode_a1;
  v_lap := v_lap || pg_temp.baris(v_judul = 'true', 'Kode baru berlaku tepat 7 hari', coalesce(v_judul, 'null'));

  r := pg_temp.coba(v_d, 'authenticated', pg_temp.sql_gabung('0123-4567-89AB-CDEF'));
  v_lap := v_lap || pg_temp.baris(r = 'OK:kode_tidak_valid:', 'Kode yang tidak ada ditolak', r);
  r := pg_temp.coba(v_d, 'authenticated', pg_temp.sql_gabung('asal-ketik'));
  v_lap := v_lap || pg_temp.baris(r = 'OK:kode_tidak_valid:', 'Kode berbentuk salah ditolak', r);
  r := pg_temp.coba(v_d, 'authenticated', pg_temp.sql_gabung(null));
  v_lap := v_lap || pg_temp.baris(r = 'OK:kode_tidak_valid:', 'Kode kosong (null) ditolak', r);

  -- Satu pengguna, satu rumah tangga (migrasi 6): B sudah punya rumah tangga B.
  r := pg_temp.coba(v_a, 'authenticated', format('select public.buat_kode_undangan(%L)', v_rt_a));
  v_kode_ab := substr(r, 4);
  r := pg_temp.coba(v_b, 'authenticated', pg_temp.sql_gabung(v_kode_ab));
  v_lap := v_lap || pg_temp.baris(r = 'OK:sudah_punya_rumah_tangga:', 'B (sudah punya rumah tangga B) ditolak bergabung ke rumah tangga A: sudah_punya_rumah_tangga', r);

  select dipakai_pada is null into v_judul from public.kode_undangan where kode = v_kode_ab;
  v_lap := v_lap || pg_temp.baris(v_judul = 'true', 'Kode tidak hangus oleh penolakan "sudah punya rumah tangga"', coalesce(v_judul, 'null'));

  r := pg_temp.coba(v_b, 'authenticated', 'select count(*)::text from public.rumah_tangga');
  v_lap := v_lap || pg_temp.baris(r = 'OK:1', 'B tetap hanya melihat 1 rumah tangga (miliknya sendiri)', r);

  r := pg_temp.coba(v_b, 'authenticated', 'select count(*)::text from public.kode_undangan');
  v_lap := v_lap || pg_temp.baris(r = 'OK:1', 'B hanya melihat kode rumah tangga yang ia buat sendiri (B), bukan kode A', r);

  r := pg_temp.coba(v_a, 'authenticated', 'select count(*)::text from public.rumah_tangga');
  v_lap := v_lap || pg_temp.baris(r = 'OK:1', 'A tetap tidak melihat rumah tangga B', r);

  -- Kode yang sama dipakai G (belum punya rumah tangga) -> berhasil.
  r := pg_temp.coba(v_g, 'authenticated', pg_temp.sql_gabung(v_kode_ab));
  v_lap := v_lap || pg_temp.baris(r = 'OK:ok:' || v_rt_a, 'G (belum punya rumah tangga) bergabung ke rumah tangga A dengan kode yang tadi ditolak untuk B', r);

  -- Rumah tangga A kini beranggota A, C, G (3 orang). D masuk -> 4 (penuh).
  r := pg_temp.coba(v_a, 'authenticated', format('select public.buat_kode_undangan(%L)', v_rt_a));
  v_kode_a3 := substr(r, 4);
  r := pg_temp.coba(v_d, 'authenticated', pg_temp.sql_gabung(
         lower(substr(v_kode_a3, 1, 4) || '-' || substr(v_kode_a3, 5, 4) || ' ' || substr(v_kode_a3, 9, 4) || '-' || substr(v_kode_a3, 13, 4))));
  v_lap := v_lap || pg_temp.baris(r = 'OK:ok:' || v_rt_a, 'Kode diketik huruf kecil dengan tanda hubung/spasi tetap diterima', r);

  -- Rumah tangga A sudah 4 anggota (A, C, G, D) = penuh.
  select count(*)::text into v_judul from public.anggota_rumah_tangga where rumah_tangga_id = v_rt_a;
  v_lap := v_lap || pg_temp.baris(v_judul = '4', 'Rumah tangga A kini beranggota 4 orang', v_judul);

  -- Kode sah yang dibuat SEBELUM penuh (diselipkan lewat admin), dipakai SESUDAH penuh.
  v_kode_a4 := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 16));
  insert into public.kode_undangan (rumah_tangga_id, kode, dibuat_oleh) values (v_rt_a, v_kode_a4, v_a);

  r := pg_temp.coba(v_e, 'authenticated', pg_temp.sql_gabung(v_kode_a4));
  v_lap := v_lap || pg_temp.baris(r = 'OK:rumah_tangga_penuh:', 'RUMAH TANGGA PENUH (maks 4): anggota ke-5 ditolak', r);

  select dipakai_pada is null into v_judul from public.kode_undangan where kode = v_kode_a4;
  v_lap := v_lap || pg_temp.baris(v_judul = 'true', 'Kode yang ditolak karena penuh TIDAK hangus', coalesce(v_judul, 'null'));

  r := pg_temp.coba(v_a, 'authenticated', format('select public.buat_kode_undangan(%L)', v_rt_a));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:rumah_tangga_penuh', 'Membuat kode baru untuk rumah tangga penuh ditolak', r);

  r := pg_temp.coba(v_d, 'authenticated', pg_temp.sql_gabung(v_kode_a4));
  v_lap := v_lap || pg_temp.baris(r = 'OK:sudah_anggota:', 'Anggota yang memakai kode rumah tangganya sendiri: ditolak "sudah anggota"', r);

  select dipakai_pada is null into v_judul from public.kode_undangan where kode = v_kode_a4;
  v_lap := v_lap || pg_temp.baris(v_judul = 'true', 'Kode tidak hangus oleh percobaan "sudah anggota"', coalesce(v_judul, 'null'));

  -- Membatalkan kode.
  r := pg_temp.coba(v_c, 'authenticated', format($q$
    with x as (delete from public.kode_undangan where kode = %L returning 1) select count(*)::text from x$q$, v_kode_a4));
  v_lap := v_lap || pg_temp.baris(r = 'OK:0', 'Anggota biasa tidak bisa membatalkan kode', r);
  r := pg_temp.coba(v_a, 'authenticated', format($q$
    with x as (delete from public.kode_undangan where kode = %L returning 1) select count(*)::text from x$q$, v_kode_a4));
  v_lap := v_lap || pg_temp.baris(r = 'OK:1', 'Pembuat bisa membatalkan kode yang belum terpakai', r);
  r := pg_temp.coba(v_a, 'authenticated', format($q$
    with x as (delete from public.kode_undangan where kode = %L returning 1) select count(*)::text from x$q$, v_kode_a1));
  v_lap := v_lap || pg_temp.baris(r = 'OK:0', 'Kode yang sudah terpakai tidak bisa dihapus (jejak tetap ada)', r);

  -- =================================================================
  v_lap := v_lap || E'\n== 4. Pengunjung belum login (anon) ==\n';
  -- =================================================================
  r := pg_temp.coba(null, 'anon', 'select count(*)::text from public.rumah_tangga');
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:42501:', 'anon ditolak membaca rumah_tangga', r);
  r := pg_temp.coba(null, 'anon', 'select count(*)::text from public.anggota_rumah_tangga');
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:42501:', 'anon ditolak membaca anggota_rumah_tangga', r);
  r := pg_temp.coba(null, 'anon', 'select count(*)::text from public.kode_undangan');
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:42501:', 'anon ditolak membaca kode_undangan', r);
  r := pg_temp.coba(null, 'anon', 'select count(*)::text from public.kantong');
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:42501:', 'anon ditolak membaca kantong', r);
  r := pg_temp.coba(null, 'anon', pg_temp.sql_gabung('0123-4567-89AB-CDEF'));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:42501:', 'anon ditolak menjalankan gabung_dengan_kode', r);
  r := pg_temp.coba(null, 'anon', $q$select public.buat_rumah_tangga('X')::text$q$);
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:42501:', 'anon ditolak menjalankan buat_rumah_tangga', r);
  r := pg_temp.coba(null, 'anon', format('select public.buat_kode_undangan(%L)', v_rt_a));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:42501:', 'anon ditolak menjalankan buat_kode_undangan', r);
  r := pg_temp.coba(null, 'anon', format('select public.pakai_contoh_kantong(%L)::text', v_rt_a));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:42501:', 'anon ditolak menjalankan pakai_contoh_kantong', r);
  r := pg_temp.coba(null, 'anon', format('select private.adalah_anggota(%L)::text', v_rt_a));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:42501:', 'anon tidak bisa menyentuh fungsi pembantu di schema private', r);

  -- =================================================================
  v_lap := v_lap || E'\n== 5. Aturan data kantong ==\n';
  -- =================================================================
  r := pg_temp.coba(v_a, 'authenticated', format($q$
    with x as (insert into public.kantong (rumah_tangga_id, nama, limit_bulanan, variabel, urutan)
               values (%L, 'Kantong Baru', 100000, true, 10) returning limit_harian) select limit_harian::text from x$q$, v_rt_a));
  v_lap := v_lap || pg_temp.baris(r = 'OK:3333', 'Kantong baru variabel: limit harian dihitung otomatis (100000/30 = 3333)', r);

  r := pg_temp.coba(v_a, 'authenticated', format($q$
    with x as (insert into public.kantong (rumah_tangga_id, nama, limit_bulanan) values (%L, '  kantong BARU ', 5) returning 1) select count(*)::text from x$q$, v_rt_a));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:23505:', 'Nama kantong kembar (beda huruf besar/kecil) ditolak', r);

  r := pg_temp.coba(v_a, 'authenticated', format($q$
    with x as (insert into public.kantong (rumah_tangga_id, nama, limit_bulanan) values (%L, 'Minus', -1) returning 1) select count(*)::text from x$q$, v_rt_a));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:23514:', 'Limit negatif ditolak', r);

  r := pg_temp.coba(v_a, 'authenticated', format($q$
    with x as (insert into public.kantong (rumah_tangga_id, nama, limit_bulanan) values (%L, 'Kosong', 0) returning 1),
         y as (insert into public.kantong (rumah_tangga_id, nama, limit_bulanan) values (%L, %L, 1) returning 1)
    select count(*)::text from x$q$, v_rt_a, v_rt_a, repeat('n', 61)));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:23514:', 'Nama kantong 61 huruf ditolak (maks 60)', r);

  r := pg_temp.coba(v_a, 'authenticated', format($q$
    with x as (insert into public.kantong (rumah_tangga_id, nama, limit_bulanan, limit_harian) values (%L, 'Palsu', 1, 999) returning 1) select count(*)::text from x$q$, v_rt_a));
  -- Ditolak dengan 42501 (tanpa izin kolom) atau 428C9 (kolom hasil hitungan).
  v_lap := v_lap || pg_temp.baris(left(r, 10) in ('ERR:42501:', 'ERR:428C9:'), 'Kolom hitungan (limit_harian) tidak bisa diisi/dipalsukan', r);

  r := pg_temp.coba(v_a, 'authenticated', format($q$
    with x as (update public.kantong set variabel = true, limit_bulanan = 900000 where id = %L returning limit_harian, limit_mingguan) select limit_harian || '/' || limit_mingguan from x$q$, v_kantong_a));
  v_lap := v_lap || pg_temp.baris(r = 'OK:30000/210000', 'Mengubah limit bulanan: limit harian/mingguan ikut dihitung ulang', r);

  r := pg_temp.coba(v_a, 'authenticated', format($q$
    with x as (delete from public.kantong where id = %L returning 1) select count(*)::text from x$q$, v_kantong_a));
  v_lap := v_lap || pg_temp.baris(r = 'OK:1', 'Kantong boleh dihapus oleh anggota rumah tangganya', r);


  -- =================================================================
  v_lap := v_lap || E'\n== 6. Perkuatan (migrasi 4 dan 5) ==\n';
  -- =================================================================
  -- ---- Nama aneh (dites sebelum batas kantong, agar galatnya terbaca benar)
  r := pg_temp.coba(v_a, 'authenticated', $q$select public.buat_rumah_tangga('Rumah' || chr(8203) || 'ku')::text$q$);
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:nama_tidak_valid', 'Nama rumah tangga berisi spasi lebar-nol ditolak', r);

  r := pg_temp.coba(v_a, 'authenticated', $q$select public.buat_rumah_tangga('Baris' || chr(10) || 'baru')::text$q$);
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:nama_tidak_valid', 'Nama rumah tangga berisi baris baru ditolak', r);

  r := pg_temp.coba(v_a, 'authenticated', format($q$
    with x as (insert into public.kantong (rumah_tangga_id, nama, limit_bulanan) values (%L, chr(8203), 1) returning 1) select count(*)::text from x$q$, v_rt_a));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:23514:', 'Nama kantong yang hanya berisi karakter tak terlihat ditolak', r);

  r := pg_temp.coba(v_a, 'authenticated', format($q$
    with x as (insert into public.kantong (rumah_tangga_id, nama, limit_bulanan) values (%L, 'a' || chr(10) || 'b', 1) returning 1) select count(*)::text from x$q$, v_rt_a));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:23514:', 'Nama kantong berisi baris baru ditolak', r);

  -- ---- Batas jumlah kantong (maks 50)
  select count(*) into v_n from public.kantong where rumah_tangga_id = v_rt_a;
  r := pg_temp.coba(v_a, 'authenticated', format($q$
    with x as (insert into public.kantong (rumah_tangga_id, nama, limit_bulanan)
               select %L, 'isi ' || g, 1 from generate_series(1, %s) g returning 1) select count(*)::text from x$q$, v_rt_a, 50 - v_n));
  v_lap := v_lap || pg_temp.baris(r = 'OK:' || (50 - v_n), 'Anggota bisa mengisi kantong sampai tepat 50', r);
  r := pg_temp.coba(v_a, 'authenticated', format($q$
    with x as (insert into public.kantong (rumah_tangga_id, nama, limit_bulanan) values (%L, 'ke-51', 1) returning 1) select count(*)::text from x$q$, v_rt_a));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:batas_kantong', 'Kantong ke-51 ditolak (batas 50)', r);

  -- Rumah tangga B diisi 50 kantong lewat admin; orang luar TIDAK boleh bisa
  -- mengintipnya lewat pesan galat (harus tetap "tidak ada izin", bukan "batas").
  select count(*) into v_n from public.kantong where rumah_tangga_id = v_rt_b;
  insert into public.kantong (rumah_tangga_id, nama, limit_bulanan)
    select v_rt_b, 'pengisi ' || g, 1 from generate_series(1, 50 - v_n) g;
  r := pg_temp.coba(v_a, 'authenticated', format($q$
    with x as (insert into public.kantong (rumah_tangga_id, nama, limit_bulanan) values (%L, 'intip', 1) returning 1) select count(*)::text from x$q$, v_rt_b));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:42501:', 'Orang luar tidak bisa mengintip "rumah tangga B penuh kantong" lewat galat', r);

  -- ---- Satu pengguna, satu rumah tangga (migrasi 6)
  r := pg_temp.coba(v_a, 'authenticated', $q$select public.buat_rumah_tangga('Kedua')::text$q$);
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:sudah_punya_rumah_tangga', 'Pembuat (A) tidak bisa membuat rumah tangga kedua', r);
  r := pg_temp.coba(v_d, 'authenticated', $q$select public.buat_rumah_tangga('Ketiga')::text$q$);
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:sudah_punya_rumah_tangga', 'Anggota biasa (D) tidak bisa membuat rumah tangga baru', r);
  select count(*) into v_n from public.rumah_tangga where nama in ('Kedua', 'Ketiga');
  v_lap := v_lap || pg_temp.baris(v_n = 0, 'Penolakan tidak meninggalkan rumah tangga setengah jadi', v_n::text);

  select count(*) into v_n from pg_indexes
  where schemaname = 'public' and tablename = 'anggota_rumah_tangga' and indexname = 'anggota_satu_rumah_tangga';
  v_lap := v_lap || pg_temp.baris(v_n = 1, 'Indeks unik "satu pengguna satu rumah tangga" terpasang di database', v_n::text);

  -- Gembok terakhir: bahkan admin database pun tidak bisa menyisipkan keanggotaan kedua.
  begin
    insert into public.anggota_rumah_tangga (rumah_tangga_id, user_id, peran) values (v_rt_b, v_a, 'anggota');
    v_x := 'LOLOS (salah)';
  exception when unique_violation then
    v_x := 'ditolak';
  end;
  v_lap := v_lap || pg_temp.baris(v_x = 'ditolak', 'Keanggotaan kedua untuk pengguna yang sama ditolak langsung oleh database (23505)', v_x);

  -- ---- Batas kode aktif per rumah tangga (maks 5)
  r := pg_temp.coba(v_b, 'authenticated', format($q$select count(*)::text from (select public.buat_kode_undangan(%L) from generate_series(1, 4)) s$q$, v_rt_b));
  v_lap := v_lap || pg_temp.baris(r = 'OK:4', 'B membuat 4 kode lagi (total 5 aktif)', r);
  r := pg_temp.coba(v_b, 'authenticated', format('select public.buat_kode_undangan(%L)', v_rt_b));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:terlalu_banyak_kode', 'Kode aktif ke-6 ditolak', r);

  -- ---- Akun anonim
  r := pg_temp.coba(v_f, 'authenticated', $q$select public.buat_rumah_tangga('Anon')::text$q$,
         format('{"sub":"%s","is_anonymous":true}', v_f));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:akun_anonim', 'Akun anonim ditolak membuat rumah tangga', r);
  r := pg_temp.coba(v_f, 'authenticated', pg_temp.sql_gabung('0123-4567-89AB-CDEF'),
         format('{"sub":"%s","is_anonymous":true}', v_f));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:akun_anonim', 'Akun anonim ditolak bergabung dengan kode', r);
  r := pg_temp.coba(v_f, 'authenticated', $q$select public.buat_rumah_tangga('Keluarga F')::text$q$,
         format('{"sub":"%s","is_anonymous":false}', v_f));
  v_lap := v_lap || pg_temp.baris(left(r, 3) = 'OK:', 'Akun biasa (is_anonymous=false) tetap bisa membuat rumah tangga', r);

  -- ---- Pembatasan tebakan kode (10 kegagalan / 15 menit)
  v_ok := 0;
  for v_i in 1..10 loop
    r := pg_temp.coba(v_f, 'authenticated', pg_temp.sql_gabung(lpad(to_hex(v_i), 16, 'F')));
    if r = 'OK:kode_tidak_valid:' then v_ok := v_ok + 1; end if;
  end loop;
  v_lap := v_lap || pg_temp.baris(v_ok = 10, '10 tebakan salah pertama dijawab "kode tidak valid"', v_ok::text);

  r := pg_temp.coba(v_f, 'authenticated', pg_temp.sql_gabung(lpad(to_hex(99), 16, 'F')));
  v_lap := v_lap || pg_temp.baris(r = 'OK:terlalu_banyak_percobaan:', 'Tebakan ke-11 diblokir: terlalu banyak percobaan', r);

  select kode into v_x from public.kode_undangan where rumah_tangga_id = v_rt_b and dipakai_pada is null limit 1;
  r := pg_temp.coba(v_f, 'authenticated', pg_temp.sql_gabung(v_x));
  v_lap := v_lap || pg_temp.baris(r = 'OK:terlalu_banyak_percobaan:', 'Selama diblokir, bahkan kode yang SAH pun tidak diterima (tebakan tidak bisa "dikonfirmasi")', r);

  r := pg_temp.coba(v_e, 'authenticated', pg_temp.sql_gabung(v_x));
  v_lap := v_lap || pg_temp.baris(r = 'OK:ok:' || v_rt_b, 'Pengguna lain (E) tidak terpengaruh pemblokiran F', r);

  select count(*) into v_n from private.percobaan_gabung where user_id = v_e;
  v_lap := v_lap || pg_temp.baris(v_n = 0, 'Bergabung yang berhasil tidak dicatat sebagai percobaan gagal', v_n::text);

  r := pg_temp.coba(v_f, 'authenticated', 'select count(*)::text from private.percobaan_gabung');
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:42501:', 'Pengguna login tidak bisa membaca catatan percobaan', r);
  r := pg_temp.coba(null, 'anon', 'select count(*)::text from private.percobaan_gabung');
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:42501:', 'anon tidak bisa membaca catatan percobaan', r);

  -- ---- Kelola anggota: rumah tangga A beranggota A (pembuat), C, G, D
  r := pg_temp.coba(v_c, 'authenticated', format('select count(*)::text from public.daftar_anggota(%L)', v_rt_a));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:bukan_pembuat', 'Anggota biasa tidak bisa melihat daftar anggota (email)', r);
  r := pg_temp.coba(v_f, 'authenticated', format('select count(*)::text from public.daftar_anggota(%L)', v_rt_a));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:bukan_pembuat', 'Orang luar tidak bisa melihat daftar anggota rumah tangga A', r);
  r := pg_temp.coba(v_a, 'authenticated', format('select count(*)::text from public.daftar_anggota(%L)', v_rt_a));
  v_lap := v_lap || pg_temp.baris(r = 'OK:4', 'Pembuat A melihat 4 anggota rumah tangganya', r);
  r := pg_temp.coba(v_a, 'authenticated', format('select count(*)::text from public.daftar_anggota(%L)', v_rt_b));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:bukan_pembuat', 'A tidak bisa melihat anggota rumah tangga B', r);
  r := pg_temp.coba(null, 'anon', format('select count(*)::text from public.daftar_anggota(%L)', v_rt_a));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:42501:', 'anon ditolak menjalankan daftar_anggota', r);

  r := pg_temp.coba(v_a, 'authenticated', format('select public.keluarkan_anggota(%L, %L)::text', v_rt_a, v_a));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:tidak_bisa_keluarkan_diri', 'Pembuat tidak bisa mengeluarkan dirinya sendiri', r);
  r := pg_temp.coba(v_c, 'authenticated', format('select public.keluarkan_anggota(%L, %L)::text', v_rt_a, v_g));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:bukan_pembuat', 'Anggota biasa tidak bisa mengeluarkan anggota lain', r);
  r := pg_temp.coba(v_a, 'authenticated', format('select public.keluarkan_anggota(%L, %L)::text', v_rt_b, v_b));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:bukan_pembuat', 'A tidak bisa mengeluarkan anggota dari rumah tangga B', r);
  r := pg_temp.coba(v_a, 'authenticated', format('select public.keluarkan_anggota(%L, %L)::text', v_rt_a, v_f));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:anggota_tidak_ditemukan', 'Mengeluarkan orang yang bukan anggota ditolak', r);
  r := pg_temp.coba(null, 'anon', format('select public.keluarkan_anggota(%L, %L)::text', v_rt_a, v_c));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:42501:', 'anon ditolak menjalankan keluarkan_anggota', r);

  r := pg_temp.coba(v_a, 'authenticated', format('select public.keluarkan_anggota(%L, %L)::text', v_rt_a, v_c));
  v_lap := v_lap || pg_temp.baris(left(r, 3) = 'OK:', 'Pembuat A mengeluarkan anggota C', r);
  r := pg_temp.coba(v_c, 'authenticated', 'select (select count(*) from public.rumah_tangga) || ''/'' || (select count(*) from public.kantong) || ''/'' || (select count(*) from public.anggota_rumah_tangga)');
  v_lap := v_lap || pg_temp.baris(r = 'OK:0/0/0', 'C yang dikeluarkan langsung tidak melihat data apa pun lagi', r);
  r := pg_temp.coba(v_c, 'authenticated', format($q$
    with x as (update public.kantong set nama = 'Balas dendam' where rumah_tangga_id = %L returning 1) select count(*)::text from x$q$, v_rt_a));
  v_lap := v_lap || pg_temp.baris(r = 'OK:0', 'C yang dikeluarkan tidak bisa mengubah kantong lagi', r);

  -- ---- Yang dikeluarkan boleh bergabung / membuat lagi (migrasi 6)
  select kode into v_x from public.kode_undangan where rumah_tangga_id = v_rt_b and dipakai_pada is null limit 1;
  r := pg_temp.coba(v_c, 'authenticated', pg_temp.sql_gabung(v_x));
  v_lap := v_lap || pg_temp.baris(r = 'OK:ok:' || v_rt_b, 'C yang dikeluarkan dari A boleh bergabung ke rumah tangga lain (B)', r);
  r := pg_temp.coba(v_c, 'authenticated', format('select count(*)::text from public.rumah_tangga where id = %L', v_rt_a));
  v_lap := v_lap || pg_temp.baris(r = 'OK:0', 'C di rumah tangga barunya tetap tidak melihat rumah tangga A', r);

  r := pg_temp.coba(v_b, 'authenticated', format('select public.keluarkan_anggota(%L, %L)::text', v_rt_b, v_e));
  v_lap := v_lap || pg_temp.baris(left(r, 3) = 'OK:', 'Pembuat B mengeluarkan anggota E', r);
  r := pg_temp.coba(v_e, 'authenticated', $q$select public.buat_rumah_tangga('Keluarga E')::text$q$);
  v_lap := v_lap || pg_temp.baris(left(r, 3) = 'OK:', 'E yang dikeluarkan boleh membuat rumah tangga baru', r);
  r := pg_temp.coba(v_e, 'authenticated', 'select count(*)::text from public.rumah_tangga');
  v_lap := v_lap || pg_temp.baris(r = 'OK:1', 'E hanya melihat rumah tangga barunya (bukan B lagi)', r);

  -- ---- Pembuat hilang: anggota lain diangkat (rumah tangga A: A, G, D)
  delete from auth.users where id = v_a;
  select count(*) into v_n from public.anggota_rumah_tangga where rumah_tangga_id = v_rt_a and peran = 'pembuat';
  v_lap := v_lap || pg_temp.baris(v_n = 1, 'Akun pembuat dihapus: tepat satu anggota lain diangkat jadi pembuat', v_n::text);
  select count(*) into v_n from public.anggota_rumah_tangga where rumah_tangga_id = v_rt_a;
  v_lap := v_lap || pg_temp.baris(v_n = 2, 'Anggota rumah tangga A yang tersisa: 2 orang', v_n::text);
  select count(*) into v_n from public.anggota_rumah_tangga where rumah_tangga_id = v_rt_a and peran = 'pembuat' and user_id in (v_g, v_d);
  v_lap := v_lap || pg_temp.baris(v_n = 1, 'Pembuat baru adalah salah satu anggota yang tersisa (G atau D)', v_n::text);

  -- ---------- Rangkuman ----------
  v_gagal := (length(v_lap) - length(replace(v_lap, '[GAGAL]', ''))) / 7;
  v_total := v_gagal + (length(v_lap) - length(replace(v_lap, '[LULUS]', ''))) / 7;

  -- ERROR ini DISENGAJA: ia membatalkan semua data uji (lihat penjelasan di atas).
  raise exception E'\n\n%\n(Ini bukan kerusakan: error ini sengaja agar semua data uji dibatalkan.)\n%',
    case when v_gagal = 0
      then 'SEMUA ' || v_total || ' UJI LULUS'
      else 'ADA ' || v_gagal || ' DARI ' || v_total || ' UJI GAGAL' end,
    v_lap;
end;
$uji$;
