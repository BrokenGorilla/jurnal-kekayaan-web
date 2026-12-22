-- =====================================================================
-- UJI PRIVASI OTOMATIS (jalankan SETELAH migrasi 1 sampai 9, 11, 12, 13, dan 14)
-- (Migrasi 10 tidak dibutuhkan uji ini; bila ada, jalankan juga.)
-- =====================================================================
-- Cara memakai: SQL Editor -> New query -> tempel SELURUH isi file ini
-- -> Run.
--
-- Apa yang terjadi:
--   1. Skrip membuat 11 pengguna PALSU (A sampai G, lalu P, Q, R, S) dan beberapa rumah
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

-- sql_tambah(): perintah menambah transaksi (hasilnya id transaksi baru).
create or replace function pg_temp.sql_tambah(p_rt uuid, p_kantong uuid, p_jumlah text, p_catatan text, p_tanggal date)
returns text
language sql
as $$
  select format('with x as (insert into public.transaksi (rumah_tangga_id, kantong_id, jumlah, catatan, tanggal) values (%L, %L, %s, %L, %L) returning id) select id::text from x',
                p_rt, p_kantong, p_jumlah, p_catatan, p_tanggal);
$$;

-- sql_ringkas(): perintah membaca ringkasan satu kantong pada "waktu acuan"
-- tertentu. Hasil: hari_ini|awal_minggu|awal_bulan|harian|mingguan|bulanan.
create or replace function pg_temp.sql_ringkas(p_rt uuid, p_kantong uuid, p_waktu text)
returns text
language sql
as $$
  select format('select h.hari_ini::text || ''|'' || h.awal_minggu::text || ''|'' || h.awal_bulan::text || ''|'' || h.terpakai_harian || ''|'' || h.terpakai_mingguan || ''|'' || h.terpakai_bulanan from private.hitung_ringkasan(%L, %L::timestamptz) h where h.kantong_id = %L',
                p_rt, p_waktu, p_kantong);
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


-- sql_tambah_pribadi(): seperti sql_tambah(), tetapi menyebut kolom pribadi
-- (bisa true, false, atau null untuk menguji aturan "wajib terisi").
create or replace function pg_temp.sql_tambah_pribadi(p_rt uuid, p_kantong uuid, p_jumlah text, p_catatan text, p_tanggal date, p_pribadi boolean)
returns text
language sql
as $$
  select format('with x as (insert into public.transaksi (rumah_tangga_id, kantong_id, jumlah, catatan, tanggal, pribadi) values (%L, %L, %s, %L, %L, %L) returning id) select id::text from x',
                p_rt, p_kantong, p_jumlah, p_catatan, p_tanggal, p_pribadi);
$$;

-- sql_lain(): jumlah pribadi anggota LAIN per tanggal, sebagai 'tanggal=jumlah;...'
-- ('-' bila tidak ada baris).
create or replace function pg_temp.sql_lain(p_rt uuid, p_dari date, p_sampai date)
returns text
language sql
as $$
  select format('select coalesce(string_agg(l.tanggal::text || ''='' || l.jumlah, '';'' order by l.tanggal), ''-'') from public.laporan_pribadi_lain(%L, %L, %L) l',
                p_rt, p_dari, p_sampai);
$$;

-- sql_total(): bagian yang terlihat (laporan_harian) + bagian pribadi orang lain.
create or replace function pg_temp.sql_total(p_rt uuid, p_dari date, p_sampai date)
returns text
language sql
as $$
  select format('select ((select coalesce(sum(jumlah), 0) from public.laporan_harian(%1$L, %2$L, %3$L)) + (select coalesce(sum(jumlah), 0) from public.laporan_pribadi_lain(%1$L, %2$L, %3$L)))::text',
                p_rt, p_dari, p_sampai);
$$;

-- sql_ringkas_lain(): ringkasan pribadi orang lain pada "waktu acuan" tertentu.
-- Hasil: hari_ini|awal_minggu|awal_bulan|harian|mingguan|bulanan.
create or replace function pg_temp.sql_ringkas_lain(p_rt uuid, p_waktu text)
returns text
language sql
as $$
  select format('select h.hari_ini::text || ''|'' || h.awal_minggu::text || ''|'' || h.awal_bulan::text || ''|'' || h.terpakai_harian || ''|'' || h.terpakai_mingguan || ''|'' || h.terpakai_bulanan from private.hitung_ringkasan_pribadi_lain(%L, %L::timestamptz) h',
                p_rt, p_waktu);
$$;



-- Pembantu untuk uji impor (migrasi 14).
create or replace function pg_temp.sql_impor(p_rt uuid, p_json text)
returns text
language sql
as $$
  select format('select i.ke_transaksi || ''|'' || i.ke_kotak_masuk || ''|'' || i.dilewati from public.impor_transaksi(%L, %L::jsonb) i', p_rt, p_json);
$$;

create or replace function pg_temp.baris_impor(p_kunci text, p_tanggal date, p_jumlah bigint, p_catatan text, p_sumber text, p_kantong uuid)
returns jsonb
language sql
as $$
  select jsonb_build_object('kunci', p_kunci, 'tanggal', p_tanggal, 'jumlah', p_jumlah,
                            'catatan', p_catatan, 'sumber', p_sumber, 'kantong_id', p_kantong);
$$;

create or replace function pg_temp.sql_sumber(p_rt uuid, p_nama text, p_alamat text)
returns text
language sql
as $$
  select format('with x as (insert into public.sumber_email (rumah_tangga_id, nama, alamat) values (%L, %L, %L) returning 1) select count(*)::text from x', p_rt, p_nama, p_alamat);
$$;

create or replace function pg_temp.sql_aturan(p_rt uuid, p_kata text, p_kantong uuid)
returns text
language sql
as $$
  select format('with x as (insert into public.aturan_kata_kunci (rumah_tangga_id, kata_kunci, kantong_id) values (%L, %L, %L) returning 1) select count(*)::text from x', p_rt, p_kata, p_kantong);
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
  v_hari date;     -- hari ini menurut WIB
  v_ka uuid;       -- kantong pertama rumah tangga A
  v_ka2 uuid;      -- kantong kedua rumah tangga A
  v_kb uuid;       -- kantong pertama rumah tangga B
  v_t1 uuid;       -- transaksi uji milik A
  v_tb uuid;       -- transaksi uji milik B
  v_total_a integer;
  v_rt_e uuid;     -- rumah tangga milik E (untuk uji periode)
  v_k1 uuid;
  v_k2 uuid;
  v_k3 uuid;
  v_kx uuid;       -- kantong lain di rumah tangga A (untuk uji pindah kantong)
  -- Bagian 10 (transaksi pribadi, migrasi 11): rumah tangga P beranggota P, Q, R.
  v_p uuid := gen_random_uuid();
  v_q uuid := gen_random_uuid();
  v_r uuid := gen_random_uuid();
  v_rt_p uuid;
  v_kp1 uuid;
  v_kp2 uuid;
  v_kp3 uuid;
  v_tp_bersama uuid;
  v_tp_priv1 uuid;
  v_tp_priv2 uuid;
  v_tp_kemarin uuid;
  v_tp_q uuid;
  v_tot bigint;
  -- Bagian 13 (fondasi impor, migrasi 14): S = anggota kedua di rumah tangga P.
  v_s uuid := gen_random_uuid();
  v_kk1 uuid;
  v_kk2 uuid;
  v_kk3 uuid;
  v_kb2 uuid;      -- kantong milik rumah tangga B (orang luar bagi P)
  v_inbox uuid;
  v_tr uuid;
  r2 text;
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


  -- =================================================================
  v_lap := v_lap || E'\n== 7. Transaksi (migrasi 7) ==\n';
  -- =================================================================
  v_hari := (now() at time zone 'Asia/Jakarta')::date;
  -- "id" ditambahkan sebagai pemutus seri: beberapa kantong uji bisa punya urutan
  -- dan waktu buat yang sama (satu transaksi), dan tanpa pemutus seri dua query
  -- terpisah bisa memilih baris yang SAMA. Kantong kedua dipilih secara eksplisit
  -- BUKAN kantong pertama.
  select id into v_ka  from public.kantong where rumah_tangga_id = v_rt_a order by urutan, dibuat_pada, id limit 1;
  select id into v_ka2 from public.kantong where rumah_tangga_id = v_rt_a and id <> v_ka order by urutan, dibuat_pada, id limit 1;
  select id into v_kb  from public.kantong where rumah_tangga_id = v_rt_b order by urutan, dibuat_pada, id limit 1;

  -- ---- Struktur keamanan tabel
  select relrowsecurity::text into v_judul from pg_class where oid = 'public.transaksi'::regclass;
  v_lap := v_lap || pg_temp.baris(v_judul = 'true', 'RLS menyala di tabel transaksi', coalesce(v_judul, 'null'));

  select count(*) into v_n from pg_policies where schemaname = 'public' and tablename = 'transaksi';
  v_lap := v_lap || pg_temp.baris(v_n = 4, 'Tabel transaksi punya 4 policy (lihat/tambah/ubah/hapus)', v_n::text);

  v_lap := v_lap || pg_temp.baris(
    not (has_table_privilege('anon', 'public.transaksi', 'select')
      or has_table_privilege('anon', 'public.transaksi', 'insert')
      or has_table_privilege('anon', 'public.transaksi', 'update')
      or has_table_privilege('anon', 'public.transaksi', 'delete')),
    'anon tidak diberi izin apa pun di tabel transaksi (GRANT)', 'anon punya izin');

  v_lap := v_lap || pg_temp.baris(
    not has_column_privilege('authenticated', 'public.transaksi', 'dicatat_oleh', 'insert')
    and not has_column_privilege('authenticated', 'public.transaksi', 'dicatat_oleh', 'update')
    and not has_column_privilege('authenticated', 'public.transaksi', 'rumah_tangga_id', 'update')
    and not has_column_privilege('authenticated', 'public.transaksi', 'id', 'update'),
    'Pengguna login tak punya izin menulis dicatat_oleh (insert/update), rumah_tangga_id dan id (update)', 'izin kolom terlalu longgar');

  -- ---- Menambah, mengubah, menghapus oleh anggota
  r := pg_temp.coba(v_a, 'authenticated', pg_temp.sql_tambah(v_rt_a, v_ka, '25000', 'Makan siang', v_hari));
  v_lap := v_lap || pg_temp.baris(left(r, 3) = 'OK:', 'Anggota (A) menambah transaksi (Rp25.000, catatan, hari ini)', r);
  v_t1 := substr(r, 4)::uuid;

  select (dicatat_oleh = v_a)::text into v_judul from public.transaksi where id = v_t1;
  v_lap := v_lap || pg_temp.baris(v_judul = 'true', 'dicatat_oleh terisi OTOMATIS dengan pengguna yang login (A)', coalesce(v_judul, 'null'));

  r := pg_temp.coba(v_a, 'authenticated', pg_temp.sql_tambah(v_rt_a, v_ka, '1000', null, v_hari));
  v_lap := v_lap || pg_temp.baris(left(r, 3) = 'OK:', 'Catatan boleh kosong (NULL)', r);
  r := pg_temp.coba(v_a, 'authenticated', pg_temp.sql_tambah(v_rt_a, v_ka, '1000', repeat('x', 100), v_hari));
  v_lap := v_lap || pg_temp.baris(left(r, 3) = 'OK:', 'Catatan tepat 100 karakter diterima', r);
  r := pg_temp.coba(v_a, 'authenticated', pg_temp.sql_tambah(v_rt_a, v_ka, '1000000000', 'batas atas', v_hari));
  v_lap := v_lap || pg_temp.baris(left(r, 3) = 'OK:', 'Jumlah tepat Rp1.000.000.000 (batas atas) diterima', r);
  r := pg_temp.coba(v_a, 'authenticated', pg_temp.sql_tambah(v_rt_a, v_ka, '1', 'batas bawah tanggal', date '2000-01-01'));
  v_lap := v_lap || pg_temp.baris(left(r, 3) = 'OK:', 'Tanggal 1 Jan 2000 (batas bawah) dan jumlah Rp1 diterima', r);

  r := pg_temp.coba(v_g, 'authenticated', pg_temp.sql_tambah(v_rt_a, v_ka, '4000', 'dari G', v_hari));
  v_lap := v_lap || pg_temp.baris(left(r, 3) = 'OK:', 'Anggota lain (G) di rumah tangga yang sama bisa menambah transaksi', r);
  select (dicatat_oleh = v_g)::text into v_judul from public.transaksi where id = substr(r, 4)::uuid;
  v_lap := v_lap || pg_temp.baris(v_judul = 'true', 'Transaksi G tercatat atas nama G (bukan A)', coalesce(v_judul, 'null'));

  r := pg_temp.coba(v_a, 'authenticated', format('select count(*)::text from public.transaksi where rumah_tangga_id = %L', v_rt_a));
  v_lap := v_lap || pg_temp.baris(r = 'OK:6', 'A melihat 6 transaksi rumah tangganya', r);

  r := pg_temp.coba(v_g, 'authenticated', format($q$
    with x as (update public.transaksi set jumlah = 30000, catatan = 'diubah G' where id = %L returning 1) select count(*)::text from x$q$, v_t1));
  v_lap := v_lap || pg_temp.baris(r = 'OK:1', 'Semua anggota boleh MENGUBAH transaksi (G mengubah transaksi buatan A)', r);
  select (dicatat_oleh = v_a)::text into v_judul from public.transaksi where id = v_t1;
  v_lap := v_lap || pg_temp.baris(v_judul = 'true', 'Setelah diubah G, pencatat tetap A', coalesce(v_judul, 'null'));

  r := pg_temp.coba(v_a, 'authenticated', format($q$
    with x as (update public.transaksi set kantong_id = %L where id = %L returning 1) select count(*)::text from x$q$, v_ka2, v_t1));
  v_lap := v_lap || pg_temp.baris(r = 'OK:1', 'Transaksi boleh dipindah ke kantong LAIN di rumah tangga yang sama', r);

  r := pg_temp.coba(v_g, 'authenticated', pg_temp.sql_tambah(v_rt_a, v_ka2, '2000', 'untuk dihapus', v_hari));
  r := pg_temp.coba(v_a, 'authenticated', format($q$
    with x as (delete from public.transaksi where id = %L returning 1) select count(*)::text from x$q$, substr(r, 4)::uuid));
  v_lap := v_lap || pg_temp.baris(r = 'OK:1', 'Semua anggota boleh MENGHAPUS transaksi (A menghapus transaksi buatan G)', r);

  -- ---- Privasi antar rumah tangga
  r := pg_temp.coba(v_b, 'authenticated', format('select count(*)::text from public.transaksi where rumah_tangga_id = %L', v_rt_a));
  v_lap := v_lap || pg_temp.baris(r = 'OK:0', 'B (rumah tangga lain) tidak melihat satu pun transaksi rumah tangga A', r);
  r := pg_temp.coba(v_f, 'authenticated', 'select count(*)::text from public.transaksi');
  v_lap := v_lap || pg_temp.baris(r = 'OK:0', 'F (rumah tangga lain, belum ada transaksi) melihat 0 transaksi', r);

  r := pg_temp.coba(v_b, 'authenticated', format($q$
    with x as (update public.transaksi set jumlah = 1 where id = %L returning 1) select count(*)::text from x$q$, v_t1));
  v_lap := v_lap || pg_temp.baris(r = 'OK:0', 'B tidak bisa MENGUBAH transaksi rumah tangga A (0 baris terubah)', r);
  r := pg_temp.coba(v_b, 'authenticated', format($q$
    with x as (delete from public.transaksi where id = %L returning 1) select count(*)::text from x$q$, v_t1));
  v_lap := v_lap || pg_temp.baris(r = 'OK:0', 'B tidak bisa MENGHAPUS transaksi rumah tangga A (0 baris terhapus)', r);

  r := pg_temp.coba(v_b, 'authenticated', pg_temp.sql_tambah(v_rt_a, v_ka, '5000', 'titipan', v_hari));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:42501:', 'B tidak bisa MENAMBAH transaksi ke rumah tangga A (izin baris)', r);

  r := pg_temp.coba(v_b, 'authenticated', pg_temp.sql_tambah(v_rt_b, v_ka, '5000', 'kantong asing', v_hari));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:23503:', 'B tidak bisa mengaitkan transaksi rumahnya ke KANTONG rumah tangga A (kunci gabungan)', r);

  r := pg_temp.coba(v_b, 'authenticated', pg_temp.sql_tambah(v_rt_b, v_kb, '5000', 'milik B', v_hari));
  if left(r, 3) <> 'OK:' then raise exception 'Persiapan gagal (transaksi B): %', r; end if;
  v_tb := substr(r, 4)::uuid;
  r := pg_temp.coba(v_b, 'authenticated', format($q$
    with x as (update public.transaksi set kantong_id = %L where id = %L returning 1) select count(*)::text from x$q$, v_ka, v_tb));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:23503:', 'B tidak bisa memindahkan transaksinya ke kantong rumah tangga A', r);

  r := pg_temp.coba(v_b, 'authenticated', format($q$
    with x as (update public.transaksi set rumah_tangga_id = %L where id = %L returning 1) select count(*)::text from x$q$, v_rt_a, v_tb));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:42501:', 'rumah_tangga_id tidak bisa diubah saat UPDATE (transaksi tak bisa "dipindah rumah")', r);

  r := pg_temp.coba(v_a, 'authenticated', format('select count(*)::text from public.transaksi where id = %L', v_tb));
  v_lap := v_lap || pg_temp.baris(r = 'OK:0', 'A tidak melihat transaksi B yang baru dibuat', r);

  -- ---- dicatat_oleh tidak bisa dipalsukan atau diubah
  r := pg_temp.coba(v_a, 'authenticated', format($q$
    with x as (insert into public.transaksi (rumah_tangga_id, kantong_id, jumlah, tanggal, dicatat_oleh) values (%L, %L, 1000, %L, %L) returning 1) select count(*)::text from x$q$, v_rt_a, v_ka, v_hari, v_g));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:42501:', 'dicatat_oleh tidak bisa DIISI/dipalsukan saat INSERT (atas nama G)', r);

  r := pg_temp.coba(v_a, 'authenticated', format($q$
    with x as (update public.transaksi set dicatat_oleh = %L where id = %L returning 1) select count(*)::text from x$q$, v_g, v_t1));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:42501:', 'dicatat_oleh tidak bisa DIUBAH saat UPDATE', r);

  r := pg_temp.coba(v_a, 'authenticated', format($q$
    with x as (update public.transaksi set dicatat_oleh = null where id = %L returning 1) select count(*)::text from x$q$, v_t1));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:42501:', 'dicatat_oleh tidak bisa dikosongkan oleh pengguna', r);

  -- Lapis kedua (trigger): disimulasikan dengan role postgres + identitas A,
  -- yaitu role yang TIDAK terhalang izin kolom.
  r := pg_temp.coba(v_a, 'postgres', format($q$
    with x as (insert into public.transaksi (rumah_tangga_id, kantong_id, jumlah, tanggal, dicatat_oleh) values (%L, %L, 1000, %L, %L) returning dicatat_oleh) select dicatat_oleh::text from x$q$, v_rt_a, v_ka, v_hari, v_g));
  v_lap := v_lap || pg_temp.baris(r = 'OK:' || v_a::text, 'Lapis kedua (trigger): dicatat_oleh yang dikirim (G) dipaksa menjadi pengguna login (A)', r);

  r := pg_temp.coba(v_a, 'postgres', format($q$
    with x as (update public.transaksi set dicatat_oleh = %L where id = %L returning 1) select count(*)::text from x$q$, v_g, v_t1));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:kolom_terkunci', 'Lapis kedua (trigger): dicatat_oleh tak bisa diubah bahkan oleh role berkuasa', r);
  r := pg_temp.coba(v_a, 'postgres', format($q$
    with x as (update public.transaksi set rumah_tangga_id = %L where id = %L returning 1) select count(*)::text from x$q$, v_rt_b, v_t1));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:kolom_terkunci', 'Lapis kedua (trigger): rumah_tangga_id tak bisa diubah bahkan oleh role berkuasa', r);
  r := pg_temp.coba(v_a, 'postgres', format($q$
    with x as (update public.transaksi set dibuat_pada = now() - interval '1 year' where id = %L returning 1) select count(*)::text from x$q$, v_t1));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:kolom_terkunci', 'Lapis kedua (trigger): dibuat_pada tak bisa diubah', r);

  -- ---- anon
  r := pg_temp.coba(null, 'anon', 'select count(*)::text from public.transaksi');
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:42501:', 'anon ditolak membaca transaksi', r);
  r := pg_temp.coba(null, 'anon', pg_temp.sql_tambah(v_rt_a, v_ka, '1000', 'anon', v_hari));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:42501:', 'anon ditolak menambah transaksi', r);
  r := pg_temp.coba(null, 'anon', format($q$
    with x as (update public.transaksi set jumlah = 1 where id = %L returning 1) select count(*)::text from x$q$, v_t1));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:42501:', 'anon ditolak mengubah transaksi', r);
  r := pg_temp.coba(null, 'anon', format($q$
    with x as (delete from public.transaksi where id = %L returning 1) select count(*)::text from x$q$, v_t1));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:42501:', 'anon ditolak menghapus transaksi', r);

  -- ---- Aturan data
  r := pg_temp.coba(v_a, 'authenticated', pg_temp.sql_tambah(v_rt_a, v_ka, '0', 'nol', v_hari));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:23514:', 'Jumlah Rp0 ditolak', r);
  r := pg_temp.coba(v_a, 'authenticated', pg_temp.sql_tambah(v_rt_a, v_ka, '-5000', 'minus', v_hari));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:23514:', 'Jumlah negatif ditolak', r);
  r := pg_temp.coba(v_a, 'authenticated', pg_temp.sql_tambah(v_rt_a, v_ka, '1000000001', 'kebesaran', v_hari));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:23514:', 'Jumlah di atas Rp1.000.000.000 ditolak', r);
  r := pg_temp.coba(v_a, 'authenticated', format($q$
    with x as (update public.transaksi set jumlah = 0 where id = %L returning 1) select count(*)::text from x$q$, v_t1));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:23514:', 'Mengubah jumlah menjadi Rp0 saat UPDATE ditolak', r);

  r := pg_temp.coba(v_a, 'authenticated', pg_temp.sql_tambah(v_rt_a, v_ka, '1000', 'besok', v_hari + 1));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:23514:', 'Tanggal besok (menurut WIB) ditolak', r);
  r := pg_temp.coba(v_a, 'authenticated', pg_temp.sql_tambah(v_rt_a, v_ka, '1000', 'jauh', v_hari + 400));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:23514:', 'Tanggal setahun lagi ditolak', r);
  r := pg_temp.coba(v_a, 'authenticated', format($q$
    with x as (update public.transaksi set tanggal = %L where id = %L returning 1) select count(*)::text from x$q$, v_hari + 1, v_t1));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:23514:', 'Mengubah tanggal ke masa depan saat UPDATE ditolak', r);
  r := pg_temp.coba(v_a, 'authenticated', pg_temp.sql_tambah(v_rt_a, v_ka, '1000', 'kuno', date '1999-12-31'));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:23514:', 'Tanggal sebelum tahun 2000 ditolak', r);

  r := pg_temp.coba(v_a, 'authenticated', pg_temp.sql_tambah(v_rt_a, v_ka, '1000', 'baris' || chr(10) || 'baru', v_hari));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:23514:', 'Catatan berisi baris baru ditolak', r);
  r := pg_temp.coba(v_a, 'authenticated', pg_temp.sql_tambah(v_rt_a, v_ka, '1000', 'tab' || chr(9) || 'di tengah', v_hari));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:23514:', 'Catatan berisi tab ditolak', r);
  r := pg_temp.coba(v_a, 'authenticated', pg_temp.sql_tambah(v_rt_a, v_ka, '1000', 'lebar' || chr(8203) || 'nol', v_hari));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:23514:', 'Catatan berisi spasi lebar-nol ditolak', r);
  r := pg_temp.coba(v_a, 'authenticated', pg_temp.sql_tambah(v_rt_a, v_ka, '1000', 'arah' || chr(8238) || 'tulis', v_hari));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:23514:', 'Catatan berisi penanda arah tulisan (RLO) ditolak', r);
  -- Lima karakter tambahan (U+2028, U+2029, U+061C, U+00AD, U+3164): diuji lewat
  -- chr(kode) supaya file ini tidak berisi karakter tak terlihat sungguhan.
  r := pg_temp.coba(v_a, 'authenticated', pg_temp.sql_tambah(v_rt_a, v_ka, '1000', 'pisah' || chr(8232) || 'baris', v_hari));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:23514:', 'Catatan berisi pemisah baris U+2028 ditolak', r);
  r := pg_temp.coba(v_a, 'authenticated', pg_temp.sql_tambah(v_rt_a, v_ka, '1000', 'pisah' || chr(8233) || 'paragraf', v_hari));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:23514:', 'Catatan berisi pemisah paragraf U+2029 ditolak', r);
  r := pg_temp.coba(v_a, 'authenticated', pg_temp.sql_tambah(v_rt_a, v_ka, '1000', 'arab' || chr(1564) || 'arah', v_hari));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:23514:', 'Catatan berisi penanda arah Arab U+061C ditolak', r);
  r := pg_temp.coba(v_a, 'authenticated', pg_temp.sql_tambah(v_rt_a, v_ka, '1000', 'hubung' || chr(173) || 'lunak', v_hari));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:23514:', 'Catatan berisi tanda hubung lunak U+00AD ditolak', r);
  r := pg_temp.coba(v_a, 'authenticated', pg_temp.sql_tambah(v_rt_a, v_ka, '1000', 'hangul' || chr(12644) || 'kosong', v_hari));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:23514:', 'Catatan berisi huruf pengisi Hangul U+3164 ditolak', r);
  r := pg_temp.coba(v_a, 'authenticated', format($q$
    with x as (update public.transaksi set catatan = 'a' || chr(8232) || 'b' where id = %L returning 1) select count(*)::text from x$q$, v_t1));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:23514:', 'Mengubah catatan jadi berisi U+2028 saat UPDATE ditolak', r);
  r := pg_temp.coba(v_a, 'authenticated', pg_temp.sql_tambah(v_rt_a, v_ka, '1000', repeat('x', 101), v_hari));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:23514:', 'Catatan 101 karakter ditolak', r);
  r := pg_temp.coba(v_a, 'authenticated', pg_temp.sql_tambah(v_rt_a, v_ka, '1000', '    ', v_hari));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:23514:', 'Catatan yang hanya berisi spasi ditolak', r);
  r := pg_temp.coba(v_a, 'authenticated', format($q$
    with x as (update public.transaksi set catatan = 'a' || chr(10) || 'b' where id = %L returning 1) select count(*)::text from x$q$, v_t1));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:23514:', 'Mengubah catatan jadi berisi baris baru saat UPDATE ditolak', r);

  r := pg_temp.coba(v_a, 'authenticated', format($q$
    insert into public.transaksi (rumah_tangga_id, jumlah, tanggal) values (%L, 1000, %L)$q$, v_rt_a, v_hari));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:23502:', 'Transaksi tanpa kantong ditolak', r);

  -- ---- Daftar pencatat (nama tanpa membuka tabel pengguna)
  r := pg_temp.coba(v_a, 'authenticated', format($q$select string_agg(nama, ',' order by nama) from public.daftar_pencatat(%L)$q$, v_rt_a));
  v_lap := v_lap || pg_temp.baris(r = 'OK:uji-a,uji-d,uji-g', 'daftar_pencatat hanya memberi bagian email sebelum "@" untuk anggota rumah tangga (A, D, G)', r);
  r := pg_temp.coba(v_g, 'authenticated', format('select count(*)::text from public.daftar_pencatat(%L)', v_rt_a));
  v_lap := v_lap || pg_temp.baris(r = 'OK:3', 'Anggota biasa (G) juga boleh memanggil daftar_pencatat rumah tangganya', r);
  r := pg_temp.coba(v_a, 'authenticated', format($q$select string_agg(nama || '/' || id_pengguna::text, ',') from public.daftar_pencatat(%L)$q$, v_rt_a));
  v_lap := v_lap || pg_temp.baris(position('@' in r) = 0 and position('uji.invalid' in r) = 0, 'Hasil daftar_pencatat tidak memuat tanda "@" maupun domain email', r);
  r := pg_temp.coba(v_b, 'authenticated', format('select count(*)::text from public.daftar_pencatat(%L)', v_rt_a));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:bukan_anggota', 'B (rumah tangga lain) tidak bisa memanggil daftar_pencatat rumah tangga A', r);
  r := pg_temp.coba(v_a, 'authenticated', format('select count(*)::text from public.daftar_pencatat(%L)', gen_random_uuid()));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:bukan_anggota', 'Rumah tangga yang tak ada dijawab sama persis: bukan_anggota (tidak membocorkan keberadaan)', r);
  r := pg_temp.coba(null, 'anon', format('select count(*)::text from public.daftar_pencatat(%L)', v_rt_a));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:42501:', 'anon ditolak menjalankan daftar_pencatat', r);
  r := pg_temp.coba(v_a, 'authenticated', format('select count(*)::text from public.daftar_pencatat(%L)', v_rt_a),
         format('{"sub":"%s","is_anonymous":true}', v_a));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:akun_anonim', 'Akun anonim ditolak menjalankan daftar_pencatat', r);
  r := pg_temp.coba(v_a, 'authenticated', 'select count(*)::text from auth.users');
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:42501:', 'Pengguna login TIDAK bisa membaca tabel auth.users langsung', r);
  r := pg_temp.coba(null, 'anon', 'select count(*)::text from auth.users');
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:42501:', 'anon TIDAK bisa membaca tabel auth.users', r);

  -- ---- Menghapus kantong ikut menghapus transaksinya
  select count(*) into v_n from public.transaksi where kantong_id = v_ka2;
  v_lap := v_lap || pg_temp.baris(v_n = 1, 'Kantong kedua kini berisi 1 transaksi (yang dipindahkan tadi)', v_n::text);
  r := pg_temp.coba(v_g, 'authenticated', format($q$
    with x as (delete from public.kantong where id = %L returning 1) select count(*)::text from x$q$, v_ka2));
  v_lap := v_lap || pg_temp.baris(r = 'OK:1', 'Anggota (G) menghapus kantong yang berisi transaksi', r);
  select count(*) into v_n from public.transaksi where kantong_id = v_ka2;
  v_lap := v_lap || pg_temp.baris(v_n = 0, 'Transaksi milik kantong yang dihapus ikut terhapus', v_n::text);
  select count(*) into v_n from public.transaksi where kantong_id = v_ka;
  v_lap := v_lap || pg_temp.baris(v_n > 0, 'Transaksi di kantong lain tidak ikut terhapus', v_n::text);

  -- ---- Batas jumlah transaksi per rumah tangga (maks 1.000)
  select count(*) into v_n from public.transaksi where rumah_tangga_id = v_rt_a;
  insert into public.transaksi (rumah_tangga_id, kantong_id, jumlah, tanggal, dicatat_oleh)
    select v_rt_a, v_ka, 1000, v_hari, v_a from generate_series(1, 995 - v_n);
  select count(*) into v_n from public.transaksi where rumah_tangga_id = v_rt_a;
  v_lap := v_lap || pg_temp.baris(v_n = 995, 'Persiapan: rumah tangga A diisi sampai 995 transaksi', v_n::text);

  r := pg_temp.coba(v_a, 'authenticated', format($q$
    with x as (insert into public.transaksi (rumah_tangga_id, kantong_id, jumlah, tanggal)
               select %L, %L, 1000, %L from generate_series(1, 10) returning 1) select count(*)::text from x$q$, v_rt_a, v_ka, v_hari));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:batas_transaksi', 'Menambah 10 sekaligus saat sisa 5 ditolak seluruhnya (batas 1.000)', r);
  select count(*) into v_n from public.transaksi where rumah_tangga_id = v_rt_a;
  v_lap := v_lap || pg_temp.baris(v_n = 995, 'Penolakan tadi tidak menyisakan transaksi setengah jadi (tetap 995)', v_n::text);

  r := pg_temp.coba(v_a, 'authenticated', format($q$
    with x as (insert into public.transaksi (rumah_tangga_id, kantong_id, jumlah, tanggal)
               select %L, %L, 1000, %L from generate_series(1, 5) returning 1) select count(*)::text from x$q$, v_rt_a, v_ka, v_hari));
  v_lap := v_lap || pg_temp.baris(r = 'OK:5', 'Anggota bisa mengisi sampai tepat 1.000 transaksi', r);
  r := pg_temp.coba(v_g, 'authenticated', pg_temp.sql_tambah(v_rt_a, v_ka, '1000', 'ke-1001', v_hari));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:batas_transaksi', 'Transaksi ke-1001 ditolak (batas berlaku untuk semua anggota)', r);
  r := pg_temp.coba(v_b, 'authenticated', pg_temp.sql_tambah(v_rt_a, v_ka, '1000', 'intip', v_hari));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:42501:', 'Orang luar tidak bisa mengintip "rumah tangga A penuh transaksi" lewat galat', r);
  r := pg_temp.coba(v_b, 'authenticated', pg_temp.sql_tambah(v_rt_b, v_kb, '1000', 'masih bisa', v_hari));
  v_lap := v_lap || pg_temp.baris(left(r, 3) = 'OK:', 'Batas penuh milik rumah tangga A tidak mengganggu rumah tangga B', r);
  r := pg_temp.coba(v_a, 'authenticated', format($q$
    with x as (delete from public.transaksi where id in (select id from public.transaksi where rumah_tangga_id = %L limit 1) returning 1) select count(*)::text from x$q$, v_rt_a));
  v_lap := v_lap || pg_temp.baris(r = 'OK:1', 'Menghapus satu transaksi dari rumah tangga yang penuh', r);
  r := pg_temp.coba(v_a, 'authenticated', pg_temp.sql_tambah(v_rt_a, v_ka, '1000', 'setelah hapus', v_hari));
  v_lap := v_lap || pg_temp.baris(left(r, 3) = 'OK:', 'Setelah satu transaksi dihapus, satu transaksi baru bisa ditambah lagi', r);

  -- ---- Anggota yang dikeluarkan tidak melihat transaksi lagi
  r := pg_temp.coba(v_c, 'authenticated', format('select count(*)::text from public.transaksi where rumah_tangga_id = %L', v_rt_b));
  v_lap := v_lap || pg_temp.baris(r = 'OK:2', 'Sebelum dikeluarkan, C (anggota B) melihat 2 transaksi rumah tangga B', r);
  r := pg_temp.coba(v_b, 'authenticated', format('select public.keluarkan_anggota(%L, %L)::text', v_rt_b, v_c));
  v_lap := v_lap || pg_temp.baris(left(r, 3) = 'OK:', 'Pembuat B mengeluarkan C', r);
  r := pg_temp.coba(v_c, 'authenticated', 'select count(*)::text from public.transaksi');
  v_lap := v_lap || pg_temp.baris(r = 'OK:0', 'C yang dikeluarkan tidak melihat satu transaksi pun lagi', r);
  r := pg_temp.coba(v_c, 'authenticated', pg_temp.sql_tambah(v_rt_b, v_kb, '1000', 'balas dendam', v_hari));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:42501:', 'C yang dikeluarkan tidak bisa menambah transaksi lagi', r);
  r := pg_temp.coba(v_c, 'authenticated', format($q$
    with x as (update public.transaksi set jumlah = 1 where id = %L returning 1) select count(*)::text from x$q$, v_tb));
  v_lap := v_lap || pg_temp.baris(r = 'OK:0', 'C yang dikeluarkan tidak bisa mengubah transaksi lagi', r);
  r := pg_temp.coba(v_c, 'authenticated', format($q$
    with x as (delete from public.transaksi where id = %L returning 1) select count(*)::text from x$q$, v_tb));
  v_lap := v_lap || pg_temp.baris(r = 'OK:0', 'C yang dikeluarkan tidak bisa menghapus transaksi lagi', r);
  r := pg_temp.coba(v_c, 'authenticated', format('select count(*)::text from public.daftar_pencatat(%L)', v_rt_b));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:bukan_anggota', 'C yang dikeluarkan tidak bisa lagi memanggil daftar_pencatat rumah tangga B', r);


  -- =================================================================
  v_lap := v_lap || E'\n== 8. Ringkasan pemakaian & periode WIB (migrasi 8) ==\n';
  -- =================================================================
  -- Memakai rumah tangga milik E (kosong) dengan 3 kantong uji, dan TANGGAL
  -- TETAP di masa lalu supaya hasilnya pasti. Tiap kasus berpura-pura bahwa
  -- "sekarang" adalah waktu tertentu (parameter kedua private.hitung_ringkasan).
  -- Kalender 2026: 1 Maret 2026 = hari MINGGU; 2 Maret = Senin; 1 Januari 2026 = Kamis.
  select id into v_rt_e from public.rumah_tangga where nama = 'Keluarga E';
  insert into public.kantong (rumah_tangga_id, nama, limit_bulanan, variabel, urutan) values
    (v_rt_e, 'Uji pekan', 3000000, true, 1),
    (v_rt_e, 'Uji tahun', 3000000, true, 2),
    (v_rt_e, 'Tanpa transaksi', 500000, false, 3);
  select id into v_k1 from public.kantong where rumah_tangga_id = v_rt_e and nama = 'Uji pekan';
  select id into v_k2 from public.kantong where rumah_tangga_id = v_rt_e and nama = 'Uji tahun';
  select id into v_k3 from public.kantong where rumah_tangga_id = v_rt_e and nama = 'Tanpa transaksi';

  -- Kantong "Uji pekan": sekitar pergantian pekan DAN bulan (Feb -> Mar 2026).
  --   22 Feb (Min) 100 | 23 Feb (Sen) 2.000 | 28 Feb (Sab) 30.000
  --   1 Mar (Min) 400.000 | 2 Mar (Sen) 5.000.000
  r := '';
  for v_i in 1..5 loop
    r := pg_temp.coba(v_e, 'authenticated', pg_temp.sql_tambah(v_rt_e, v_k1,
           (array['100','2000','30000','400000','5000000'])[v_i], null,
           (array[date '2026-02-22', date '2026-02-23', date '2026-02-28', date '2026-03-01', date '2026-03-02'])[v_i]));
    if left(r, 3) <> 'OK:' then raise exception 'Persiapan gagal (transaksi uji pekan %): %', v_i, r; end if;
  end loop;
  -- Kantong "Uji tahun": pergantian tahun (Des 2025 -> Jan 2026).
  --   29 Des (Sen) 300 | 31 Des (Rab) 1.000 | 1 Jan (Kam) 20.000
  for v_i in 1..3 loop
    r := pg_temp.coba(v_e, 'authenticated', pg_temp.sql_tambah(v_rt_e, v_k2,
           (array['300','1000','20000'])[v_i], null,
           (array[date '2025-12-29', date '2025-12-31', date '2026-01-01'])[v_i]));
    if left(r, 3) <> 'OK:' then raise exception 'Persiapan gagal (transaksi uji tahun %): %', v_i, r; end if;
  end loop;

  -- Format hasil: hari_ini|awal_minggu|awal_bulan|harian|mingguan|bulanan
  r := pg_temp.coba(v_e, 'authenticated', pg_temp.sql_ringkas(v_rt_e, v_k1, '2026-03-01 23:59:59+07'));
  v_lap := v_lap || pg_temp.baris(r = 'OK:2026-03-01|2026-02-23|2026-03-01|400000|432000|400000',
    'Minggu 23.59.59 WIB: masih hari Minggu; pekan dimulai Senin 23 Feb (lintas bulan); bulan baru mulai 1 Mar', r);

  r := pg_temp.coba(v_e, 'authenticated', pg_temp.sql_ringkas(v_rt_e, v_k1, '2026-03-02 00:00:00+07'));
  v_lap := v_lap || pg_temp.baris(r = 'OK:2026-03-02|2026-03-02|2026-03-01|5000000|5000000|5400000',
    'Senin 00.00.00 WIB: hari dan pekan baru dimulai (transaksi Minggu keluar dari harian dan mingguan, tetap di bulanan)', r);

  -- Jebakan UTC: Senin 00.30 WIB = Minggu 17.30 UTC. Penghitungan memakai tanggal UTC akan salah hari.
  r := pg_temp.coba(v_e, 'authenticated', pg_temp.sql_ringkas(v_rt_e, v_k1, '2026-03-01 17:30:00+00'));
  v_lap := v_lap || pg_temp.baris(r = 'OK:2026-03-02|2026-03-02|2026-03-01|5000000|5000000|5400000',
    'Jebakan UTC: Minggu 17.30 UTC sudah SENIN 00.30 WIB, dan dihitung sebagai Senin', r);

  r := pg_temp.coba(v_e, 'authenticated', pg_temp.sql_ringkas(v_rt_e, v_k1, '2026-03-01 16:59:59+00'));
  v_lap := v_lap || pg_temp.baris(r = 'OK:2026-03-01|2026-02-23|2026-03-01|400000|432000|400000',
    'Satu detik sebelum tengah malam WIB (16.59.59 UTC) masih Minggu', r);

  r := pg_temp.coba(v_e, 'authenticated', pg_temp.sql_ringkas(v_rt_e, v_k1, '2026-02-28 23:59:59+07'));
  v_lap := v_lap || pg_temp.baris(r = 'OK:2026-02-28|2026-02-23|2026-02-01|30000|32000|32100',
    'Sabtu 28 Feb 23.59.59 WIB: transaksi hari-hari setelahnya tidak ikut terhitung', r);

  r := pg_temp.coba(v_e, 'authenticated', pg_temp.sql_ringkas(v_rt_e, v_k2, '2025-12-31 17:00:00+00'));
  v_lap := v_lap || pg_temp.baris(r = 'OK:2026-01-01|2025-12-29|2026-01-01|20000|21300|20000',
    'Pergantian tahun: 31 Des 17.00 UTC = 1 Jan 00.00 WIB; bulan Januari baru, pekan masih dari Senin 29 Des', r);

  r := pg_temp.coba(v_e, 'authenticated', pg_temp.sql_ringkas(v_rt_e, v_k2, '2025-12-31 16:59:59+00'));
  v_lap := v_lap || pg_temp.baris(r = 'OK:2025-12-31|2025-12-29|2025-12-01|1000|1300|1300',
    'Satu detik sebelum pergantian tahun WIB: masih 31 Des, transaksi 1 Jan belum dihitung', r);

  r := pg_temp.coba(v_e, 'authenticated', pg_temp.sql_ringkas(v_rt_e, v_k3, '2026-03-02 00:00:00+07'));
  v_lap := v_lap || pg_temp.baris(r = 'OK:2026-03-02|2026-03-02|2026-03-01|0|0|0',
    'Kantong tanpa transaksi tetap muncul dengan hitungan 0 (bukan hilang)', r);

  r := pg_temp.coba(v_e, 'authenticated', format('select count(*)::text from private.hitung_ringkasan(%L, now())', v_rt_e));
  v_lap := v_lap || pg_temp.baris(r = 'OK:3', 'Ada tepat satu baris per kantong (3)', r);

  -- Fungsi publik memakai jam database. Transaksi bertanggal "hari ini menurut WIB"
  -- (yang bisa saja sudah berbeda dari tanggal UTC) harus langsung terhitung.
  r := pg_temp.coba(v_e, 'authenticated', format('select count(*)::text from public.ringkasan_kantong(%L) where terpakai_bulanan > 0', v_rt_e));
  v_lap := v_lap || pg_temp.baris(r = 'OK:0', 'ringkasan_kantong (jam sekarang): data uji bertanggal lampau tidak terhitung di bulan ini', r);
  r := pg_temp.coba(v_e, 'authenticated', pg_temp.sql_tambah(v_rt_e, v_k1, '777', 'hari ini WIB', v_hari));
  v_lap := v_lap || pg_temp.baris(left(r, 3) = 'OK:', 'Transaksi bertanggal hari ini (WIB) diterima', r);
  r := pg_temp.coba(v_e, 'authenticated', format($q$
    select h.hari_ini::text || '|' || h.terpakai_harian || '|' || h.terpakai_mingguan || '|' || h.terpakai_bulanan
    from public.ringkasan_kantong(%L) h where h.kantong_id = %L$q$, v_rt_e, v_k1));
  v_lap := v_lap || pg_temp.baris(r = 'OK:' || v_hari::text || '|777|777|777',
    'ringkasan_kantong: "hari ini" = tanggal Jakarta (' || v_hari::text || '), dan transaksi hari ini terhitung di ketiga periode', r);

  -- ---- Keamanan fungsi ringkasan
  select count(*) into v_n from pg_proc p
  where p.proname in ('ringkasan_kantong', 'hitung_ringkasan') and p.prosecdef;
  v_lap := v_lap || pg_temp.baris(v_n = 0, 'Fungsi ringkasan BUKAN security definer (RLS pemanggil tetap berlaku)', v_n::text);
  select count(*) into v_n from pg_proc p
  where p.proname in ('ringkasan_kantong', 'hitung_ringkasan');
  v_lap := v_lap || pg_temp.baris(v_n = 2, 'Tepat dua fungsi ringkasan terpasang (publik dan private)', v_n::text);

  r := pg_temp.coba(v_b, 'authenticated', format('select count(*)::text from public.ringkasan_kantong(%L)', v_rt_e));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:bukan_anggota', 'Orang luar tidak bisa meminta ringkasan rumah tangga lain', r);
  r := pg_temp.coba(v_b, 'authenticated', format('select count(*)::text from private.hitung_ringkasan(%L, now())', v_rt_e));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:bukan_anggota', 'Versi private pun memeriksa keanggotaan', r);
  r := pg_temp.coba(v_b, 'authenticated', format('select count(*)::text from public.ringkasan_kantong(%L)', gen_random_uuid()));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:bukan_anggota', 'Rumah tangga yang tak ada dijawab sama persis (tidak membocorkan keberadaan)', r);
  r := pg_temp.coba(null, 'anon', format('select count(*)::text from public.ringkasan_kantong(%L)', v_rt_e));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:42501:', 'anon ditolak menjalankan ringkasan_kantong', r);
  r := pg_temp.coba(null, 'anon', format('select count(*)::text from private.hitung_ringkasan(%L, now())', v_rt_e));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:42501:', 'anon tidak bisa menyentuh private.hitung_ringkasan', r);
  r := pg_temp.coba(v_e, 'authenticated', format('select count(*)::text from public.ringkasan_kantong(%L)', v_rt_e),
         format('{"sub":"%s","is_anonymous":true}', v_e));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:akun_anonim', 'Akun anonim ditolak menjalankan ringkasan_kantong', r);
  r := pg_temp.coba(v_e, 'authenticated', format('select count(*)::text from public.ringkasan_kantong(%L)', v_rt_a));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:bukan_anggota', 'E tidak bisa meminta ringkasan rumah tangga A', r);
  r := pg_temp.coba(v_c, 'authenticated', format('select count(*)::text from public.ringkasan_kantong(%L)', v_rt_b));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:bukan_anggota', 'C yang sudah dikeluarkan dari B tidak bisa meminta ringkasan B', r);

  -- =================================================================
  v_lap := v_lap || E'\n== 9. Laporan harian & aksi ubah/hapus dari lembar transaksi (migrasi 9) ==\n';
  -- =================================================================
  -- Memakai rumah tangga E (kantong v_k1, v_k2, v_k3 dari bagian 8). Data lama:
  --   v_k1: 22 Feb 100 | 23 Feb 2.000 | 28 Feb 30.000 | 1 Mar 400.000 | 2 Mar 5.000.000
  --   v_k2: 29 Des 2025 300 | 31 Des 2025 1.000 | 1 Jan 2026 20.000
  -- Tambahan: dua transaksi lagi pada 1 Mar (satu di v_k1, satu di v_k2) untuk menguji
  -- penggabungan per hari dan per kantong.
  r := pg_temp.coba(v_e, 'authenticated', pg_temp.sql_tambah(v_rt_e, v_k1, '600', 'laporan', date '2026-03-01'));
  if left(r, 3) <> 'OK:' then raise exception 'Persiapan gagal (laporan 1): %', r; end if;
  r := pg_temp.coba(v_e, 'authenticated', pg_temp.sql_tambah(v_rt_e, v_k2, '50', 'laporan', date '2026-03-01'));
  if left(r, 3) <> 'OK:' then raise exception 'Persiapan gagal (laporan 2): %', r; end if;

  -- ---- Angka benar
  r := pg_temp.coba(v_e, 'authenticated', format($q$
    select count(*)::text || '|' || sum(jumlah)::text || '|' || sum(banyak_transaksi)::text
    from public.laporan_harian(%L, '2026-02-22', '2026-03-02')$q$, v_rt_e));
  v_lap := v_lap || pg_temp.baris(r = 'OK:6|5432750|7',
    'laporan_harian 22 Feb-2 Mar: 6 baris (hari x kantong), total Rp5.432.750, 7 transaksi', r);

  r := pg_temp.coba(v_e, 'authenticated', format($q$
    select string_agg(l.kantong_id::text || '=' || l.jumlah || '/' || l.banyak_transaksi, ';' order by l.kantong_id)
    from public.laporan_harian(%L, '2026-03-01', '2026-03-01') l$q$, v_rt_e));
  v_lap := v_lap || pg_temp.baris(
    r = 'OK:' || (select string_agg(x.k::text || '=' || x.j, ';' order by x.k)
                  from (values (v_k1, '400600/2'), (v_k2, '50/1')) as x(k, j)),
    'Satu hari, dua kantong: jumlah dan banyak transaksi dijumlahkan per kantong (1 Mar)', r);

  r := pg_temp.coba(v_e, 'authenticated', format($q$
    select count(*)::text from public.laporan_harian(%L, '2026-03-02', '2026-03-02')$q$, v_rt_e));
  v_lap := v_lap || pg_temp.baris(r = 'OK:1', 'Batas rentang inklusif: dari = sampai = 2 Mar hanya memuat hari itu', r);

  r := pg_temp.coba(v_e, 'authenticated', format($q$
    select coalesce(sum(jumlah), 0)::text from public.laporan_harian(%L, '2026-02-23', '2026-02-28')$q$, v_rt_e));
  v_lap := v_lap || pg_temp.baris(r = 'OK:32000', 'Rentang 23-28 Feb (Senin sampai Sabtu) tidak ikut menghitung Minggu 22 Feb maupun 1 Mar', r);

  r := pg_temp.coba(v_e, 'authenticated', format($q$
    select count(*)::text || '|' || sum(jumlah)::text from public.laporan_harian(%L, '2025-12-29', '2026-01-01')$q$, v_rt_e));
  v_lap := v_lap || pg_temp.baris(r = 'OK:3|21300', 'Rentang lintas tahun (29 Des 2025 - 1 Jan 2026) lengkap: 3 baris, Rp21.300', r);

  r := pg_temp.coba(v_e, 'authenticated', format($q$
    select count(*)::text from public.laporan_harian(%L, '2025-03-01', '2026-03-31') l where l.kantong_id = %L$q$, v_rt_e, v_k3));
  v_lap := v_lap || pg_temp.baris(r = 'OK:0', 'Kantong tanpa transaksi tidak muncul di laporan (tidak ada baris bernilai 0)', r);

  r := pg_temp.coba(v_e, 'authenticated', format($q$
    select count(*)::text from public.laporan_harian(%L, '2027-01-01', '2027-01-31')$q$, v_rt_e));
  v_lap := v_lap || pg_temp.baris(r = 'OK:0', 'Rentang kosong menghasilkan 0 baris (bukan galat)', r);

  -- ---- Rentang tanggal dijaga
  r := pg_temp.coba(v_e, 'authenticated', format($q$
    select count(*)::text from public.laporan_harian(%L, '2026-03-02', '2026-03-01')$q$, v_rt_e));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:rentang_tidak_valid', 'Rentang terbalik (sampai < dari) ditolak', r);
  r := pg_temp.coba(v_e, 'authenticated', format($q$
    select count(*)::text from public.laporan_harian(%L, '2025-01-01', '2026-02-06')$q$, v_rt_e));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:rentang_tidak_valid', 'Rentang 401 hari ditolak (batas 400 hari)', r);
  r := pg_temp.coba(v_e, 'authenticated', format($q$
    select count(*)::text from public.laporan_harian(%L, '2025-01-01', '2026-02-05')$q$, v_rt_e));
  v_lap := v_lap || pg_temp.baris(left(r, 3) = 'OK:', 'Rentang tepat 400 hari masih diterima', r);
  r := pg_temp.coba(v_e, 'authenticated', format($q$
    select count(*)::text from public.laporan_harian(%L, null, '2026-03-01')$q$, v_rt_e));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:rentang_tidak_valid', 'Tanggal kosong (null) ditolak', r);

  -- ---- Keamanan fungsi
  select count(*) into v_n from pg_proc p where p.proname = 'laporan_harian';
  v_lap := v_lap || pg_temp.baris(v_n = 1, 'Tepat satu fungsi laporan_harian terpasang', v_n::text);
  select count(*) into v_n from pg_proc p where p.proname = 'laporan_harian' and p.prosecdef;
  v_lap := v_lap || pg_temp.baris(v_n = 0, 'laporan_harian BUKAN security definer (RLS pemanggil tetap berlaku)', v_n::text);
  select count(*) into v_n from pg_proc p
  where p.proname = 'laporan_harian' and p.proconfig @> array['search_path=""'];
  v_lap := v_lap || pg_temp.baris(v_n = 1, 'laporan_harian memakai search_path kosong', v_n::text);
  select count(*) into v_n from pg_proc p
  where p.proname = 'laporan_harian'
    and pg_get_function_result(p.oid) = 'TABLE(tanggal date, kantong_id uuid, jumlah bigint, banyak_transaksi integer)';
  v_lap := v_lap || pg_temp.baris(v_n = 1, 'Hasil laporan_harian hanya angka: tanggal, kantong, jumlah, banyak (tanpa catatan/pencatat)', v_n::text);
  v_lap := v_lap || pg_temp.baris(
    has_function_privilege('anon', 'public.laporan_harian(uuid,date,date)', 'execute') = false
    and has_function_privilege('authenticated', 'public.laporan_harian(uuid,date,date)', 'execute'),
    'Hanya authenticated yang boleh menjalankan laporan_harian (anon tidak)', 'izin eksekusi salah');

  -- ---- Privasi: orang luar, tanpa rumah tangga, anon, anonim
  r := pg_temp.coba(v_b, 'authenticated', format($q$
    select count(*)::text from public.laporan_harian(%L, '2026-02-22', '2026-03-02')$q$, v_rt_e));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:bukan_anggota', 'Rumah tangga lain (B) tidak bisa membaca laporan rumah tangga E', r);
  r := pg_temp.coba(v_e, 'authenticated', format($q$
    select count(*)::text from public.laporan_harian(%L, '2026-02-22', '2026-03-02')$q$, v_rt_a));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:bukan_anggota', 'E tidak bisa membaca laporan rumah tangga A', r);
  r := pg_temp.coba(v_c, 'authenticated', format($q$
    select count(*)::text from public.laporan_harian(%L, '2026-02-22', '2026-03-02')$q$, v_rt_e));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:bukan_anggota', 'Pengguna tanpa rumah tangga (C) ditolak, tidak mendapat data apa pun', r);
  r := pg_temp.coba(v_b, 'authenticated', format($q$
    select count(*)::text from public.laporan_harian(%L, '2026-02-22', '2026-03-02')$q$, gen_random_uuid()));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:bukan_anggota', 'Rumah tangga yang tidak ada dijawab sama persis (tidak membocorkan keberadaan)', r);
  r := pg_temp.coba(null, 'anon', format($q$
    select count(*)::text from public.laporan_harian(%L, '2026-02-22', '2026-03-02')$q$, v_rt_e));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:42501:', 'anon ditolak menjalankan laporan_harian', r);
  r := pg_temp.coba(v_e, 'authenticated', format($q$
    select count(*)::text from public.laporan_harian(%L, '2026-02-22', '2026-03-02')$q$, v_rt_e),
    format('{"sub":"%s","is_anonymous":true}', v_e));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:akun_anonim', 'Akun anonim ditolak menjalankan laporan_harian', r);
  r := pg_temp.coba(null, 'authenticated', format($q$
    select count(*)::text from public.laporan_harian(%L, '2026-02-22', '2026-03-02')$q$, v_rt_e));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:belum_login', 'Tanpa login (role authenticated tanpa sub) ditolak', r);

  -- ---- RLS tetap berlaku DI DALAM fungsi (security invoker).
  -- Kita pasang sementara aturan "baris bernilai 600 disembunyikan". Angka laporan
  -- harus ikut berkurang. (Transaksi pribadi orang lain memakai mekanisme yang sama,
  -- tetapi angkanya ditambal kembali oleh laporan_pribadi_lain; lihat bagian 10.)
  execute 'create policy uji_sembunyi on public.transaksi as restrictive for select to authenticated using (jumlah <> 600)';
  r := pg_temp.coba(v_e, 'authenticated', format($q$
    select sum(jumlah)::text || '|' || sum(banyak_transaksi)::text from public.laporan_harian(%L, '2026-03-01', '2026-03-01')$q$, v_rt_e));
  v_lap := v_lap || pg_temp.baris(r = 'OK:400050|2',
    'RLS berlaku di dalam laporan_harian: baris yang disembunyikan policy tidak ikut terjumlah', r);
  execute 'drop policy uji_sembunyi on public.transaksi';
  r := pg_temp.coba(v_e, 'authenticated', format($q$
    select sum(jumlah)::text from public.laporan_harian(%L, '2026-03-01', '2026-03-01')$q$, v_rt_e));
  v_lap := v_lap || pg_temp.baris(r = 'OK:400650', 'Setelah policy sementara dihapus, angka kembali penuh (Rp400.650)', r);

  -- ---- Aksi dari lembar transaksi: pindah kantong, ubah tanggal, hapus.
  -- Dicoba pada transaksi rumah tangga A oleh G (anggota lain, bukan pencatat) dan oleh
  -- E (orang luar). Kolom yang dipakai (kantong_id, tanggal) memang sudah boleh di-UPDATE
  -- sejak migrasi 7; bagian ini memastikan batas-batasnya tetap tegak.
  select id into v_x from public.transaksi where rumah_tangga_id = v_rt_a and kantong_id = v_ka order by id limit 1;
  select id into v_kx from public.kantong where rumah_tangga_id = v_rt_a and id <> v_ka order by id limit 1;
  select id into v_t1 from public.transaksi where rumah_tangga_id = v_rt_a and dicatat_oleh = v_a order by id limit 1;
  v_lap := v_lap || pg_temp.baris(v_t1 is not null, 'Persiapan: ada transaksi rumah tangga A yang dicatat A', coalesce(v_t1::text, 'null'));

  r := pg_temp.coba(v_g, 'authenticated', format($q$
    with x as (update public.transaksi set kantong_id = %L where id = %L returning 1) select count(*)::text from x$q$, v_kx, v_t1));
  v_lap := v_lap || pg_temp.baris(r = 'OK:1', 'Lembar: anggota lain (G) memindahkan transaksi A ke kantong lain di rumah tangga yang sama', r);
  r := pg_temp.coba(v_g, 'authenticated', format($q$
    with x as (update public.transaksi set tanggal = %L where id = %L returning 1) select count(*)::text from x$q$, v_hari - 1, v_t1));
  v_lap := v_lap || pg_temp.baris(r = 'OK:1', 'Lembar: anggota lain (G) mengubah tanggal transaksi (kemarin)', r);
  r := pg_temp.coba(v_g, 'authenticated', format($q$
    with x as (update public.transaksi set tanggal = %L where id = %L returning 1) select count(*)::text from x$q$, v_hari + 1, v_t1));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:23514:', 'Lembar: tanggal besok (masa depan) ditolak database', r);
  r := pg_temp.coba(v_g, 'authenticated', format($q$
    with x as (update public.transaksi set kantong_id = %L where id = %L returning 1) select count(*)::text from x$q$, v_kantong_b, v_t1));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:23503:', 'Lembar: memindahkan ke kantong rumah tangga LAIN ditolak (kunci gabungan)', r);
  select (kantong_id = v_kx and tanggal = v_hari - 1)::text into v_judul from public.transaksi where id = v_t1;
  v_lap := v_lap || pg_temp.baris(v_judul = 'true', 'Setelah penolakan, transaksi tetap di kantong dan tanggal terakhir yang sah', coalesce(v_judul, 'null'));

  r := pg_temp.coba(v_e, 'authenticated', format($q$
    with x as (update public.transaksi set kantong_id = %L where id = %L returning 1) select count(*)::text from x$q$, v_ka, v_t1));
  v_lap := v_lap || pg_temp.baris(r = 'OK:0', 'Lembar: orang luar (E) tidak bisa memindahkan transaksi rumah tangga A (0 baris)', r);
  r := pg_temp.coba(v_e, 'authenticated', format($q$
    with x as (update public.transaksi set tanggal = %L where id = %L returning 1) select count(*)::text from x$q$, v_hari, v_t1));
  v_lap := v_lap || pg_temp.baris(r = 'OK:0', 'Lembar: orang luar (E) tidak bisa mengubah tanggal transaksi rumah tangga A (0 baris)', r);
  r := pg_temp.coba(v_e, 'authenticated', format($q$
    with x as (delete from public.transaksi where id = %L returning 1) select count(*)::text from x$q$, v_t1));
  v_lap := v_lap || pg_temp.baris(r = 'OK:0', 'Lembar: orang luar (E) tidak bisa menghapus transaksi rumah tangga A (0 baris)', r);
  select count(*) into v_n from public.transaksi where id = v_t1;
  v_lap := v_lap || pg_temp.baris(v_n = 1, 'Setelah percobaan orang luar, transaksi A masih ada', v_n::text);

  r := pg_temp.coba(v_g, 'authenticated', format($q$
    with x as (update public.transaksi set kantong_id = %L, tanggal = %L, jumlah = 1234, catatan = 'lembar' where id = %L returning 1) select count(*)::text from x$q$, v_ka, v_hari, v_t1));
  v_lap := v_lap || pg_temp.baris(r = 'OK:1', 'Lembar: G menyimpan perubahan lengkap (kantong, tanggal, jumlah, catatan) dalam satu kali simpan', r);
  select (dicatat_oleh = v_a)::text into v_judul from public.transaksi where id = v_t1;
  v_lap := v_lap || pg_temp.baris(v_judul = 'true', 'Pencatat asli tidak berubah walau diubah orang lain (dicatat_oleh tetap A)', coalesce(v_judul, 'null'));
  r := pg_temp.coba(v_g, 'authenticated', format($q$
    with x as (delete from public.transaksi where id = %L returning 1) select count(*)::text from x$q$, v_t1));
  v_lap := v_lap || pg_temp.baris(r = 'OK:1', 'Lembar: anggota lain (G) menghapus transaksi A', r);
  r := pg_temp.coba(v_g, 'authenticated', format($q$
    with x as (delete from public.transaksi where id = %L returning 1) select count(*)::text from x$q$, v_t1));
  v_lap := v_lap || pg_temp.baris(r = 'OK:0', 'Menghapus transaksi yang sudah hilang: 0 baris (aplikasi menampilkan "tidak ditemukan")', r);
  r := pg_temp.coba(null, 'anon', format($q$
    with x as (update public.transaksi set tanggal = %L where id = %L returning 1) select count(*)::text from x$q$, v_hari, v_x));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:42501:', 'anon ditolak mengubah tanggal transaksi', r);

  -- =================================================================
  v_lap := v_lap || E'\n== 10. Transaksi pribadi (migrasi 11) ==\n';
  -- =================================================================
  -- Rumah tangga baru "P": pembuat P, anggota Q dan R. Orang luar: B (rumah
  -- tangga lain) dan pengguna anonim/anon. Sengaja rumah tangga terpisah agar
  -- bagian lain uji ini tidak terpengaruh.
  --   Data utama (tanggal hari ini = H):
  --     bersama  : P, Rp25.000, kantong 1 (dilihat semua anggota)
  --     priv1    : P, Rp150.000, kantong 1, catatan 'hadiah'   (pribadi)
  --     priv2    : P, Rp50.000,  kantong 2, catatan 'rahasia'  (pribadi)
  --     kemarin  : P, Rp7.000,   kantong 1, H-1                (pribadi)
  --     milikq   : Q, Rp30.000,  kantong 1, catatan 'milik Q'  (pribadi)
  --   Jumlah semua = Rp262.000 pada rentang H-1 sampai H.
  insert into auth.users (id, email) values
    (v_p, 'uji-p@uji.invalid'), (v_q, 'uji-q@uji.invalid'), (v_r, 'uji-r@uji.invalid');
  r := pg_temp.coba(v_p, 'authenticated', $q$select public.buat_rumah_tangga('Keluarga P')::text$q$);
  if left(r, 3) <> 'OK:' then raise exception 'Persiapan gagal (buat RT P): %', r; end if;
  v_rt_p := substr(r, 4)::uuid;
  r := pg_temp.coba(v_p, 'authenticated', format('select public.pakai_contoh_kantong(%L)::text', v_rt_p));
  if r <> 'OK:9' then raise exception 'Persiapan gagal (kantong P): %', r; end if;
  select id into v_kp1 from public.kantong where rumah_tangga_id = v_rt_p order by urutan, dibuat_pada limit 1;
  select id into v_kp2 from public.kantong where rumah_tangga_id = v_rt_p order by urutan, dibuat_pada offset 1 limit 1;
  foreach v_x in array array[v_q::text, v_r::text] loop
    r := pg_temp.coba(v_p, 'authenticated', format('select public.buat_kode_undangan(%L)', v_rt_p));
    if left(r, 3) <> 'OK:' then raise exception 'Persiapan gagal (kode P): %', r; end if;
    r := pg_temp.coba(v_x::uuid, 'authenticated', pg_temp.sql_gabung(substr(r, 4)));
    if r <> 'OK:ok:' || v_rt_p then raise exception 'Persiapan gagal (gabung P): %', r; end if;
  end loop;

  -- ---- Saklar pribadi (migrasi 12): selama DITUTUP (bawaan), pribadi = true ditolak.
  r := pg_temp.coba(v_p, 'authenticated', pg_temp.sql_tambah_pribadi(v_rt_p, v_kp1, '1000', 'uji saklar', v_hari, true));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:pribadi_nonaktif', 'Saklar ditutup: membuat transaksi pribadi = true ditolak (pribadi_nonaktif)', r);
  r := pg_temp.coba(v_p, 'authenticated', pg_temp.sql_tambah_pribadi(v_rt_p, v_kp1, '1000', 'uji saklar', v_hari, false));
  v_lap := v_lap || pg_temp.baris(left(r, 3) = 'OK:', 'Saklar ditutup: transaksi bersama (pribadi = false) tetap bisa dibuat', r);
  if left(r, 3) = 'OK:' then
    v_x := substr(r, 4);
    r := pg_temp.coba(v_p, 'authenticated', format($q$
      with x as (update public.transaksi set pribadi = true where id = %L returning 1) select count(*)::text from x$q$, v_x));
    v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:pribadi_nonaktif', 'Saklar ditutup: mengubah transaksi bersama menjadi pribadi ditolak', r);
    r := pg_temp.coba(v_p, 'authenticated', format($q$
      with x as (update public.transaksi set catatan = 'diubah' where id = %L returning 1) select count(*)::text from x$q$, v_x));
    v_lap := v_lap || pg_temp.baris(r = 'OK:1', 'Saklar ditutup: mengubah kolom lain pada transaksi bersama tetap bisa', r);
    r := pg_temp.coba(v_p, 'authenticated', format($q$
      with x as (delete from public.transaksi where id = %L returning 1) select count(*)::text from x$q$, v_x));
    if r <> 'OK:1' then raise exception 'Persiapan gagal (hapus uji saklar): %', r; end if;
  end if;
  -- Sisa bagian 10 menguji mesin pribadi itu sendiri, jadi saklarnya DIBUKA
  -- di sini. Perubahan ini ikut dibatalkan bersama semua data uji.
  execute $ff$create or replace function private.pribadi_diizinkan() returns boolean language sql stable set search_path = '' as $gate$ select true; $gate$$ff$;

  r := pg_temp.coba(v_p, 'authenticated', pg_temp.sql_tambah_pribadi(v_rt_p, v_kp1, '25000', 'bersama', v_hari, false));
  if left(r, 3) <> 'OK:' then raise exception 'Persiapan gagal (bersama): %', r; end if;
  v_tp_bersama := substr(r, 4)::uuid;
  r := pg_temp.coba(v_p, 'authenticated', pg_temp.sql_tambah_pribadi(v_rt_p, v_kp1, '150000', 'hadiah', v_hari, true));
  if left(r, 3) <> 'OK:' then raise exception 'Persiapan gagal (priv1): %', r; end if;
  v_tp_priv1 := substr(r, 4)::uuid;
  r := pg_temp.coba(v_p, 'authenticated', pg_temp.sql_tambah_pribadi(v_rt_p, v_kp2, '50000', 'rahasia', v_hari, true));
  if left(r, 3) <> 'OK:' then raise exception 'Persiapan gagal (priv2): %', r; end if;
  v_tp_priv2 := substr(r, 4)::uuid;
  r := pg_temp.coba(v_p, 'authenticated', pg_temp.sql_tambah_pribadi(v_rt_p, v_kp1, '7000', 'kemarin', v_hari - 1, true));
  if left(r, 3) <> 'OK:' then raise exception 'Persiapan gagal (kemarin): %', r; end if;
  v_tp_kemarin := substr(r, 4)::uuid;
  r := pg_temp.coba(v_q, 'authenticated', pg_temp.sql_tambah_pribadi(v_rt_p, v_kp1, '30000', 'milik Q', v_hari, true));
  if left(r, 3) <> 'OK:' then raise exception 'Persiapan gagal (milik Q): %', r; end if;
  v_tp_q := substr(r, 4)::uuid;

  select coalesce(sum(jumlah), 0) into v_tot from public.transaksi
   where rumah_tangga_id = v_rt_p and tanggal >= v_hari - 1 and tanggal <= v_hari;
  v_lap := v_lap || pg_temp.baris(v_tot = 262000, 'Persiapan: jumlah semua transaksi rumah tangga P (H-1 sampai H) = Rp262.000', v_tot::text);

  -- ---- A. Struktur
  select count(*) into v_n from pg_attribute
   where attrelid = 'public.transaksi'::regclass and attname = 'pribadi'
     and attnotnull and atttypid = 'boolean'::regtype and not attisdropped;
  v_lap := v_lap || pg_temp.baris(v_n = 1, 'Kolom transaksi.pribadi ada, bertipe boolean dan wajib terisi', v_n::text);
  select count(*) into v_n from pg_policies where schemaname = 'public' and tablename = 'transaksi';
  v_lap := v_lap || pg_temp.baris(v_n = 4, 'Tabel transaksi tetap punya 4 policy', v_n::text);
  select count(*) into v_n from pg_policies
   where schemaname = 'public' and tablename = 'transaksi'
     and cmd in ('SELECT', 'UPDATE', 'DELETE') and qual like '%pribadi%';
  v_lap := v_lap || pg_temp.baris(v_n = 3, 'Policy lihat, ubah, dan hapus sama-sama memeriksa kolom pribadi', v_n::text);
  select count(*) into v_n from pg_policies
   where schemaname = 'public' and tablename = 'transaksi' and cmd = 'UPDATE' and with_check like '%pribadi%';
  v_lap := v_lap || pg_temp.baris(v_n = 1, 'Policy ubah juga memeriksa pribadi pada baris SESUDAH diubah (with check)', v_n::text);
  v_lap := v_lap || pg_temp.baris(
    has_column_privilege('authenticated', 'public.transaksi', 'pribadi', 'insert')
    and has_column_privilege('authenticated', 'public.transaksi', 'pribadi', 'update')
    and not has_column_privilege('anon', 'public.transaksi', 'pribadi', 'select')
    and not has_column_privilege('anon', 'public.transaksi', 'pribadi', 'insert')
    and not has_column_privilege('anon', 'public.transaksi', 'pribadi', 'update'),
    'Izin kolom pribadi: pengguna login boleh isi/ubah, anon tidak punya izin apa pun', 'izin kolom salah');
  r := pg_temp.coba(v_p, 'authenticated', pg_temp.sql_tambah(v_rt_p, v_kp1, '1', 'tanpa kolom', v_hari - 2));
  if left(r, 3) <> 'OK:' then raise exception 'Persiapan gagal (tanpa kolom): %', r; end if;
  select pribadi::text into v_judul from public.transaksi where id = substr(r, 4)::uuid;
  v_lap := v_lap || pg_temp.baris(v_judul = 'false', 'Transaksi yang dibuat TANPA menyebut pribadi otomatis bersama (default false)', coalesce(v_judul, 'null'));
  delete from public.transaksi where id = substr(r, 4)::uuid;

  -- ---- B. Siapa melihat apa
  r := pg_temp.coba(v_p, 'authenticated', format('select count(*)::text from public.transaksi where rumah_tangga_id = %L', v_rt_p));
  v_lap := v_lap || pg_temp.baris(r = 'OK:4', 'Pencatat (P) melihat 4 transaksi: 1 bersama + 3 pribadinya sendiri', r);
  r := pg_temp.coba(v_q, 'authenticated', format('select count(*)::text from public.transaksi where rumah_tangga_id = %L', v_rt_p));
  v_lap := v_lap || pg_temp.baris(r = 'OK:2', 'Q melihat 2 transaksi: yang bersama dan pribadinya sendiri (bukan pribadi P)', r);
  r := pg_temp.coba(v_r, 'authenticated', format('select count(*)::text from public.transaksi where rumah_tangga_id = %L', v_rt_p));
  v_lap := v_lap || pg_temp.baris(r = 'OK:1', 'R melihat 1 transaksi: hanya yang bersama', r);
  r := pg_temp.coba(v_b, 'authenticated', format('select count(*)::text from public.transaksi where rumah_tangga_id = %L', v_rt_p));
  v_lap := v_lap || pg_temp.baris(r = 'OK:0', 'Orang luar (B, rumah tangga lain) tidak melihat satu pun transaksi rumah tangga P', r);
  r := pg_temp.coba(v_p, 'authenticated', 'select count(*)::text from public.transaksi where pribadi');
  v_lap := v_lap || pg_temp.baris(r = 'OK:3', 'P melihat 3 baris pribadi (semuanya miliknya)', r);
  r := pg_temp.coba(v_q, 'authenticated', 'select count(*)::text from public.transaksi where pribadi');
  v_lap := v_lap || pg_temp.baris(r = 'OK:1', 'Q hanya melihat 1 baris pribadi (miliknya sendiri)', r);
  r := pg_temp.coba(v_r, 'authenticated', 'select count(*)::text from public.transaksi where pribadi');
  v_lap := v_lap || pg_temp.baris(r = 'OK:0', 'R tidak melihat baris pribadi mana pun', r);
  r := pg_temp.coba(v_q, 'authenticated', format('select count(*)::text from public.transaksi where id = %L', v_tp_priv1));
  v_lap := v_lap || pg_temp.baris(r = 'OK:0', 'Q tidak menemukan transaksi pribadi P walau tahu id-nya', r);
  r := pg_temp.coba(v_r, 'authenticated', $q$select count(*)::text from public.transaksi where catatan in ('hadiah', 'rahasia', 'milik Q')$q$);
  v_lap := v_lap || pg_temp.baris(r = 'OK:0', 'R tidak bisa menemukan catatan pribadi dengan menyaring isi catatan', r);
  r := pg_temp.coba(v_r, 'authenticated', $q$select string_agg(catatan, ',' order by catatan) from public.transaksi$q$);
  v_lap := v_lap || pg_temp.baris(r = 'OK:bersama', 'Semua catatan yang terlihat R: hanya "bersama"', r);
  r := pg_temp.coba(v_p, 'authenticated', format('select kantong_id::text from public.transaksi where id = %L', v_tp_priv1));
  v_lap := v_lap || pg_temp.baris(r = 'OK:' || v_kp1::text, 'Pencatat melihat kantong asal transaksi pribadinya', r);
  r := pg_temp.coba(v_q, 'authenticated', format('select kantong_id::text from public.transaksi where id = %L', v_tp_priv1));
  v_lap := v_lap || pg_temp.baris(r = 'OK:NULL', 'Anggota lain tidak mendapat kantong asal transaksi pribadi P (tidak ada baris)', r);
  r := pg_temp.coba(v_p, 'authenticated', format('select dicatat_oleh::text from public.transaksi where id = %L', v_tp_q));
  v_lap := v_lap || pg_temp.baris(r = 'OK:NULL', 'P tidak melihat transaksi pribadi Q (identitas pencatat tidak ikut terlihat)', r);

  -- Mengubah/menghapus transaksi pribadi orang lain: 0 baris, SAMA PERSIS dengan id yang tidak ada.
  r := pg_temp.coba(v_q, 'authenticated', format($q$
    with x as (update public.transaksi set jumlah = 1 where id = %L returning 1) select count(*)::text from x$q$, v_tp_priv1));
  v_judul := pg_temp.coba(v_q, 'authenticated', format($q$
    with x as (update public.transaksi set jumlah = 1 where id = %L returning 1) select count(*)::text from x$q$, gen_random_uuid()));
  v_lap := v_lap || pg_temp.baris(r = 'OK:0' and r = v_judul, 'Q tidak bisa MENGUBAH transaksi pribadi P: 0 baris, sama dengan id yang tidak ada', r || ' vs ' || v_judul);
  r := pg_temp.coba(v_q, 'authenticated', format($q$
    with x as (delete from public.transaksi where id = %L returning 1) select count(*)::text from x$q$, v_tp_priv1));
  v_judul := pg_temp.coba(v_q, 'authenticated', format($q$
    with x as (delete from public.transaksi where id = %L returning 1) select count(*)::text from x$q$, gen_random_uuid()));
  v_lap := v_lap || pg_temp.baris(r = 'OK:0' and r = v_judul, 'Q tidak bisa MENGHAPUS transaksi pribadi P: 0 baris, sama dengan id yang tidak ada', r || ' vs ' || v_judul);
  r := pg_temp.coba(v_r, 'authenticated', format($q$
    with x as (update public.transaksi set kantong_id = %L where id = %L returning 1) select count(*)::text from x$q$, v_kp2, v_tp_priv1));
  v_lap := v_lap || pg_temp.baris(r = 'OK:0', 'R tidak bisa memindahkan transaksi pribadi P ke kantong lain (0 baris)', r);
  r := pg_temp.coba(v_q, 'authenticated', format($q$
    with x as (update public.transaksi set pribadi = false where id = %L returning 1) select count(*)::text from x$q$, v_tp_priv1));
  v_lap := v_lap || pg_temp.baris(r = 'OK:0', 'Q tidak bisa "membuka" transaksi pribadi P menjadi bersama (0 baris)', r);
  select count(*) into v_n from public.transaksi
   where id = v_tp_priv1 and jumlah = 150000 and catatan = 'hadiah' and pribadi and dicatat_oleh = v_p;
  v_lap := v_lap || pg_temp.baris(v_n = 1, 'Setelah semua percobaan itu, transaksi pribadi P utuh (jumlah, catatan, pribadi, pencatat)', v_n::text);

  -- Transaksi bersama tetap boleh disentuh semua anggota; menjadikannya pribadi hanya boleh pencatat.
  r := pg_temp.coba(v_q, 'authenticated', format($q$
    with x as (update public.transaksi set catatan = 'bersama' where id = %L returning 1) select count(*)::text from x$q$, v_tp_bersama));
  v_lap := v_lap || pg_temp.baris(r = 'OK:1', 'Transaksi BERSAMA buatan P tetap boleh diubah anggota lain (Q)', r);
  r := pg_temp.coba(v_q, 'authenticated', format($q$
    with x as (update public.transaksi set pribadi = true where id = %L returning 1) select count(*)::text from x$q$, v_tp_bersama));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:kolom_terkunci', 'Q tidak bisa menjadikan transaksi bersama buatan P menjadi pribadi (kolom_terkunci)', r);
  r := pg_temp.coba(v_q, 'postgres', format($q$
    with x as (update public.transaksi set pribadi = true where id = %L returning 1) select count(*)::text from x$q$, v_tp_bersama));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:kolom_terkunci', 'Lapis kedua (trigger): Q tak bisa mengubah pribadi milik P bahkan dengan role berkuasa', r);
  r := pg_temp.coba(v_q, 'authenticated', format('select count(*)::text from public.transaksi where id = %L', v_tp_bersama));
  v_lap := v_lap || pg_temp.baris(r = 'OK:1', 'Transaksi bersama tetap terlihat Q setelah percobaan tadi', r);
  begin
    update public.transaksi set pribadi = true where id = v_tp_bersama;
    update public.transaksi set pribadi = false where id = v_tp_bersama;
    v_judul := 'ok';
  exception when others then
    v_judul := sqlerrm;
  end;
  v_lap := v_lap || pg_temp.baris(v_judul = 'ok', 'Admin database (tanpa pengguna login) tetap bisa mengubah kolom pribadi', v_judul);

  -- Pencatat boleh mengubah, menghapus, dan membalik penanda transaksinya sendiri.
  r := pg_temp.coba(v_p, 'authenticated', pg_temp.sql_tambah_pribadi(v_rt_p, v_kp1, '1', 'sementara', v_hari - 3, true));
  if left(r, 3) <> 'OK:' then raise exception 'Persiapan gagal (sementara): %', r; end if;
  v_x := substr(r, 4);
  r := pg_temp.coba(v_p, 'authenticated', format($q$
    with x as (update public.transaksi set jumlah = 2, catatan = 'diubah' where id = %L returning 1) select count(*)::text from x$q$, v_x::uuid));
  v_lap := v_lap || pg_temp.baris(r = 'OK:1', 'Pencatat boleh mengubah transaksi pribadinya sendiri', r);
  r := pg_temp.coba(v_p, 'authenticated', format($q$
    with x as (delete from public.transaksi where id = %L returning 1) select count(*)::text from x$q$, v_x::uuid));
  v_lap := v_lap || pg_temp.baris(r = 'OK:1', 'Pencatat boleh menghapus transaksi pribadinya sendiri', r);

  -- ---- Menambah: pencatat tidak bisa dipalsukan, pribadi wajib terisi
  r := pg_temp.coba(v_q, 'authenticated', format($q$
    with x as (insert into public.transaksi (rumah_tangga_id, kantong_id, jumlah, tanggal, pribadi, dicatat_oleh) values (%L, %L, 1000, %L, true, %L) returning 1) select count(*)::text from x$q$, v_rt_p, v_kp1, v_hari, v_p));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:42501:', 'Q tidak bisa menulis transaksi pribadi "atas nama P" (dicatat_oleh tak bisa dipalsukan)', r);
  r := pg_temp.coba(v_q, 'authenticated', pg_temp.sql_tambah_pribadi(v_rt_p, v_kp1, '1000', 'kosong', v_hari, null));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:23502:', 'pribadi tidak boleh kosong (NULL) saat menambah', r);
  r := pg_temp.coba(v_b, 'authenticated', pg_temp.sql_tambah_pribadi(v_rt_p, v_kp1, '1000', 'orang luar', v_hari, true));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:42501:', 'Orang luar (B) tidak bisa menambah transaksi pribadi ke rumah tangga P', r);
  select (dicatat_oleh = v_q and pribadi)::text into v_judul from public.transaksi where id = v_tp_q;
  v_lap := v_lap || pg_temp.baris(v_judul = 'true', 'Transaksi pribadi Q tercatat atas nama Q (otomatis) dan bertanda pribadi', coalesce(v_judul, 'null'));
  r := pg_temp.coba(null, 'anon', 'select count(*)::text from public.transaksi where pribadi');
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:42501:', 'anon ditolak membaca transaksi pribadi', r);
  r := pg_temp.coba(null, 'anon', pg_temp.sql_tambah_pribadi(v_rt_p, v_kp1, '1000', 'anon', v_hari, true));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:42501:', 'anon ditolak menambah transaksi pribadi', r);

  -- ---- C. Fungsi agregat: hanya angka per tanggal, hanya milik ORANG LAIN
  -- Rentang H-1 sampai H. Dari sisi R: pribadi P (7.000 kemarin; 150.000+50.000 hari ini)
  -- dan pribadi Q (30.000 hari ini) = 7.000 dan 230.000.
  r := pg_temp.coba(v_r, 'authenticated', pg_temp.sql_lain(v_rt_p, v_hari - 1, v_hari));
  v_lap := v_lap || pg_temp.baris(r = 'OK:' || (v_hari - 1)::text || '=7000;' || v_hari::text || '=230000',
    'R melihat jumlah pribadi anggota lain per tanggal: kemarin Rp7.000, hari ini Rp230.000 (tanpa rincian)', r);
  r := pg_temp.coba(v_p, 'authenticated', pg_temp.sql_lain(v_rt_p, v_hari - 1, v_hari));
  v_lap := v_lap || pg_temp.baris(r = 'OK:' || v_hari::text || '=30000',
    'P melihat hanya pribadi orang lain (Q Rp30.000); pribadinya sendiri TIDAK dihitung dua kali', r);
  r := pg_temp.coba(v_q, 'authenticated', pg_temp.sql_lain(v_rt_p, v_hari - 1, v_hari));
  v_lap := v_lap || pg_temp.baris(r = 'OK:' || (v_hari - 1)::text || '=7000;' || v_hari::text || '=200000',
    'Q melihat pribadi P saja: kemarin Rp7.000, hari ini Rp200.000 (transaksi bersama tidak ikut)', r);
  r := pg_temp.coba(v_r, 'authenticated', pg_temp.sql_lain(v_rt_p, v_hari - 1, v_hari - 1));
  v_lap := v_lap || pg_temp.baris(r = 'OK:' || (v_hari - 1)::text || '=7000', 'Rentang satu hari (batas inklusif) hanya memuat hari itu', r);
  r := pg_temp.coba(v_r, 'authenticated', pg_temp.sql_lain(v_rt_p, date '2020-01-01', date '2020-01-10'));
  v_lap := v_lap || pg_temp.baris(r = 'OK:-', 'Rentang tanpa transaksi pribadi: 0 baris (bukan galat)', r);

  -- Angka total yang dilihat SETIAP anggota sama: bagian terlihat + bagian pribadi orang lain.
  r := pg_temp.coba(v_p, 'authenticated', pg_temp.sql_total(v_rt_p, v_hari - 1, v_hari));
  v_lap := v_lap || pg_temp.baris(r = 'OK:262000', 'Total P (terlihat Rp232.000 + pribadi lain Rp30.000) = Rp262.000', r);
  r := pg_temp.coba(v_q, 'authenticated', pg_temp.sql_total(v_rt_p, v_hari - 1, v_hari));
  v_lap := v_lap || pg_temp.baris(r = 'OK:262000', 'Total Q (terlihat Rp55.000 + pribadi lain Rp207.000) = Rp262.000', r);
  r := pg_temp.coba(v_r, 'authenticated', pg_temp.sql_total(v_rt_p, v_hari - 1, v_hari));
  v_lap := v_lap || pg_temp.baris(r = 'OK:262000', 'Total R (terlihat Rp25.000 + pribadi lain Rp237.000) = Rp262.000, sama dengan P dan Q', r);

  -- Fungsi lama TIDAK membocorkan pribadi orang lain (tetap berhak-pemanggil).
  r := pg_temp.coba(v_r, 'authenticated', format($q$
    select coalesce(sum(jumlah), 0)::text || '|' || coalesce(sum(banyak_transaksi), 0)::text from public.laporan_harian(%L, %L, %L)$q$, v_rt_p, v_hari - 1, v_hari));
  v_lap := v_lap || pg_temp.baris(r = 'OK:25000|1', 'laporan_harian untuk R hanya memuat yang terlihat R: Rp25.000, 1 transaksi', r);
  r := pg_temp.coba(v_q, 'authenticated', format($q$
    select coalesce(sum(jumlah), 0)::text || '|' || coalesce(sum(banyak_transaksi), 0)::text from public.laporan_harian(%L, %L, %L)$q$, v_rt_p, v_hari - 1, v_hari));
  v_lap := v_lap || pg_temp.baris(r = 'OK:55000|2', 'laporan_harian untuk Q memuat bersama + pribadi Q sendiri: Rp55.000, 2 transaksi', r);
  r := pg_temp.coba(v_p, 'authenticated', format($q$
    select coalesce(sum(jumlah), 0)::text || '|' || coalesce(sum(banyak_transaksi), 0)::text from public.laporan_harian(%L, %L, %L)$q$, v_rt_p, v_hari - 1, v_hari));
  v_lap := v_lap || pg_temp.baris(r = 'OK:232000|4', 'laporan_harian untuk P memuat bersama + 3 pribadi P sendiri: Rp232.000, 4 transaksi', r);
  r := pg_temp.coba(v_r, 'authenticated', format($q$select coalesce(sum(terpakai_harian), 0)::text from public.ringkasan_kantong(%L)$q$, v_rt_p));
  v_lap := v_lap || pg_temp.baris(r = 'OK:25000', 'ringkasan_kantong (per kantong) untuk R: pemakaian hari ini hanya Rp25.000, tanpa pribadi orang lain', r);
  r := pg_temp.coba(v_q, 'authenticated', format($q$select coalesce(sum(terpakai_harian), 0)::text from public.ringkasan_kantong(%L)$q$, v_rt_p));
  v_lap := v_lap || pg_temp.baris(r = 'OK:55000', 'ringkasan_kantong untuk Q: Rp55.000 (bersama + miliknya)', r);
  r := pg_temp.coba(v_p, 'authenticated', format($q$select coalesce(sum(terpakai_harian), 0)::text from public.ringkasan_kantong(%L)$q$, v_rt_p));
  v_lap := v_lap || pg_temp.baris(r = 'OK:225000', 'ringkasan_kantong untuk P: Rp225.000 hari ini (bersama + 2 pribadi hari ini)', r);

  -- ringkasan_pribadi_lain (untuk hero Beranda): hari ini.
  r := pg_temp.coba(v_r, 'authenticated', format('select terpakai_harian::text from public.ringkasan_pribadi_lain(%L)', v_rt_p));
  v_lap := v_lap || pg_temp.baris(r = 'OK:230000', 'ringkasan_pribadi_lain untuk R: hari ini Rp230.000', r);
  r := pg_temp.coba(v_p, 'authenticated', format('select terpakai_harian::text from public.ringkasan_pribadi_lain(%L)', v_rt_p));
  v_lap := v_lap || pg_temp.baris(r = 'OK:30000', 'ringkasan_pribadi_lain untuk P: hari ini Rp30.000 (hanya milik Q)', r);
  r := pg_temp.coba(v_q, 'authenticated', format('select terpakai_harian::text from public.ringkasan_pribadi_lain(%L)', v_rt_p));
  v_lap := v_lap || pg_temp.baris(r = 'OK:200000', 'ringkasan_pribadi_lain untuk Q: hari ini Rp200.000 (hanya milik P)', r);

  -- Jejak yang sengaja masih ada: menjadikan transaksi bersama pribadi memindahkan angkanya.
  update public.transaksi set pribadi = true where id = v_tp_bersama;
  r := pg_temp.coba(v_r, 'authenticated', format('select terpakai_harian::text from public.ringkasan_pribadi_lain(%L)', v_rt_p));
  v_lap := v_lap || pg_temp.baris(r = 'OK:255000', 'Bocoran yang diketahui: transaksi bersama dijadikan pribadi, angka pribadi R naik Rp25.000 (dan transaksinya hilang dari daftar R)', r);
  r := pg_temp.coba(v_r, 'authenticated', format('select count(*)::text from public.transaksi where id = %L', v_tp_bersama));
  v_lap := v_lap || pg_temp.baris(r = 'OK:0', 'Transaksi yang dijadikan pribadi hilang dari daftar R', r);
  update public.transaksi set pribadi = false where id = v_tp_bersama;

  -- Rumah tangga lain tidak ikut: B mencatat pribadi di rumah tangganya sendiri.
  r := pg_temp.coba(v_b, 'authenticated', pg_temp.sql_tambah_pribadi(v_rt_b, v_kb, '99999', 'milik B', v_hari, true));
  v_lap := v_lap || pg_temp.baris(left(r, 3) = 'OK:', 'B mencatat transaksi pribadi di rumah tangganya sendiri', r);
  r := pg_temp.coba(v_p, 'authenticated', pg_temp.sql_lain(v_rt_p, v_hari - 1, v_hari));
  v_lap := v_lap || pg_temp.baris(r = 'OK:' || v_hari::text || '=30000', 'Pribadi rumah tangga lain (B) tidak masuk angka rumah tangga P', r);

  -- ---- Bentuk dan keamanan fungsi
  select count(*) into v_n from pg_proc p join pg_namespace s on s.oid = p.pronamespace
   where s.nspname = 'private' and p.proname = 'jumlah_pribadi_lain'
     and pg_get_function_result(p.oid) = 'TABLE(tanggal date, jumlah bigint)';
  v_lap := v_lap || pg_temp.baris(v_n = 1, 'Hasil fungsi inti hanya dua kolom: tanggal dan jumlah (tanpa kantong, catatan, pencatat, banyaknya)', v_n::text);
  select count(*) into v_n from pg_proc p join pg_namespace s on s.oid = p.pronamespace
   where s.nspname = 'public' and p.proname = 'laporan_pribadi_lain'
     and pg_get_function_result(p.oid) = 'TABLE(tanggal date, jumlah bigint)';
  v_lap := v_lap || pg_temp.baris(v_n = 1, 'Hasil laporan_pribadi_lain hanya dua kolom: tanggal dan jumlah', v_n::text);
  select count(*) into v_n from pg_proc p join pg_namespace s on s.oid = p.pronamespace
   where s.nspname = 'private' and p.proname = 'jumlah_pribadi_lain'
     and p.prosecdef and p.proconfig @> array['search_path=""'];
  v_lap := v_lap || pg_temp.baris(v_n = 1, 'Fungsi inti: security definer dengan search_path kosong', v_n::text);
  select count(*) into v_n from pg_proc p
   where p.proname in ('laporan_pribadi_lain', 'ringkasan_pribadi_lain', 'hitung_ringkasan_pribadi_lain');
  v_lap := v_lap || pg_temp.baris(v_n = 3, 'Tiga fungsi pembungkus terpasang', v_n::text);
  select count(*) into v_n from pg_proc p
   where p.proname in ('laporan_pribadi_lain', 'ringkasan_pribadi_lain', 'hitung_ringkasan_pribadi_lain',
                       'laporan_harian', 'ringkasan_kantong', 'hitung_ringkasan')
     and p.prosecdef;
  v_lap := v_lap || pg_temp.baris(v_n = 0, 'Pembungkus dan fungsi lama (laporan_harian, ringkasan_*) BUKAN security definer', v_n::text);
  select count(*) into v_n from pg_proc p
   where p.proname in ('laporan_pribadi_lain', 'ringkasan_pribadi_lain', 'hitung_ringkasan_pribadi_lain', 'jumlah_pribadi_lain')
     and not (p.proconfig @> array['search_path=""']);
  v_lap := v_lap || pg_temp.baris(v_n = 0, 'Keempat fungsi baru memakai search_path kosong', v_n::text);
  v_lap := v_lap || pg_temp.baris(
    not has_function_privilege('anon', 'private.jumlah_pribadi_lain(uuid,date,date)', 'execute')
    and not has_function_privilege('anon', 'public.laporan_pribadi_lain(uuid,date,date)', 'execute')
    and not has_function_privilege('anon', 'public.ringkasan_pribadi_lain(uuid)', 'execute')
    and not has_function_privilege('anon', 'private.hitung_ringkasan_pribadi_lain(uuid,timestamptz)', 'execute')
    and has_function_privilege('authenticated', 'public.laporan_pribadi_lain(uuid,date,date)', 'execute')
    and has_function_privilege('authenticated', 'public.ringkasan_pribadi_lain(uuid)', 'execute'),
    'anon tidak boleh menjalankan fungsi baru; authenticated boleh menjalankan yang publik', 'izin eksekusi salah');
  v_lap := v_lap || pg_temp.baris(
    not has_function_privilege('authenticated', 'private.hapus_pribadi_yatim()', 'execute')
    and not has_function_privilege('authenticated', 'private.hapus_pribadi_anggota_keluar()', 'execute')
    and not has_function_privilege('anon', 'private.hapus_pribadi_yatim()', 'execute'),
    'Fungsi pembersih (trigger) tidak bisa dijalankan langsung oleh pengguna', 'izin eksekusi salah');

  -- ---- Penjaga masukan fungsi agregat
  r := pg_temp.coba(null, 'anon', pg_temp.sql_lain(v_rt_p, v_hari - 1, v_hari));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:42501:', 'anon ditolak menjalankan laporan_pribadi_lain', r);
  r := pg_temp.coba(null, 'authenticated', pg_temp.sql_lain(v_rt_p, v_hari - 1, v_hari));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:belum_login', 'Tanpa login (role authenticated tanpa sub) ditolak', r);
  r := pg_temp.coba(v_r, 'authenticated', pg_temp.sql_lain(v_rt_p, v_hari - 1, v_hari),
                    format('{"sub":"%s","is_anonymous":true}', v_r));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:akun_anonim', 'Akun anonim ditolak', r);
  r := pg_temp.coba(v_b, 'authenticated', pg_temp.sql_lain(v_rt_p, v_hari - 1, v_hari));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:bukan_anggota', 'Orang luar (B) ditolak: bukan_anggota', r);
  r := pg_temp.coba(v_b, 'authenticated', pg_temp.sql_lain(gen_random_uuid(), v_hari - 1, v_hari));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:bukan_anggota', 'Rumah tangga yang tidak ada dijawab sama persis (tidak membocorkan keberadaan)', r);
  r := pg_temp.coba(v_b, 'authenticated', format('select count(*)::text from private.jumlah_pribadi_lain(%L, %L, %L)', v_rt_p, v_hari - 1, v_hari));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:bukan_anggota', 'Fungsi inti memeriksa keanggotaan sendiri (bukan hanya pembungkusnya)', r);
  r := pg_temp.coba(null, 'anon', format('select count(*)::text from private.jumlah_pribadi_lain(%L, %L, %L)', v_rt_p, v_hari - 1, v_hari));
  v_lap := v_lap || pg_temp.baris(left(r, 3) = 'ERR', 'anon tidak bisa memanggil fungsi inti secara langsung', r);
  r := pg_temp.coba(v_r, 'authenticated', format('select count(*)::text from public.laporan_pribadi_lain(%L, null, %L)', v_rt_p, v_hari));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:rentang_tidak_valid', 'Tanggal awal kosong (null) ditolak', r);
  r := pg_temp.coba(v_r, 'authenticated', pg_temp.sql_lain(v_rt_p, v_hari, v_hari - 1));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:rentang_tidak_valid', 'Rentang terbalik ditolak', r);
  r := pg_temp.coba(v_r, 'authenticated', pg_temp.sql_lain(v_rt_p, v_hari - 401, v_hari));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:rentang_tidak_valid', 'Rentang 401 hari ditolak (batas 400 hari)', r);
  r := pg_temp.coba(v_r, 'authenticated', pg_temp.sql_lain(v_rt_p, v_hari - 400, v_hari));
  v_lap := v_lap || pg_temp.baris(left(r, 3) = 'OK:', 'Rentang tepat 400 hari masih diterima', r);

  -- ---- Periode WIB pada ringkasan_pribadi_lain (tanggal tetap di masa lalu)
  --   P mencatat pribadi: 28 Feb 2026 (Sab) Rp1.000 | 1 Mar (Min) Rp20.000 | 2 Mar (Sen) Rp300.000
  r := pg_temp.coba(v_p, 'authenticated', pg_temp.sql_tambah_pribadi(v_rt_p, v_kp1, '1000', null, date '2026-02-28', true));
  if left(r, 3) <> 'OK:' then raise exception 'Persiapan gagal (F1): %', r; end if;
  r := pg_temp.coba(v_p, 'authenticated', pg_temp.sql_tambah_pribadi(v_rt_p, v_kp1, '20000', null, date '2026-03-01', true));
  if left(r, 3) <> 'OK:' then raise exception 'Persiapan gagal (F2): %', r; end if;
  r := pg_temp.coba(v_p, 'authenticated', pg_temp.sql_tambah_pribadi(v_rt_p, v_kp1, '300000', null, date '2026-03-02', true));
  if left(r, 3) <> 'OK:' then raise exception 'Persiapan gagal (F3): %', r; end if;

  r := pg_temp.coba(v_r, 'authenticated', pg_temp.sql_ringkas_lain(v_rt_p, '2026-03-01 16:59:59+00'));
  v_lap := v_lap || pg_temp.baris(r = 'OK:2026-03-01|2026-02-23|2026-03-01|20000|21000|20000',
    'Tepat 23.59.59 WIB Minggu 1 Mar: hari Rp20.000, pekan (sejak Sen 23 Feb) Rp21.000, bulan Rp20.000', r);
  r := pg_temp.coba(v_r, 'authenticated', pg_temp.sql_ringkas_lain(v_rt_p, '2026-03-01 17:00:00+00'));
  v_lap := v_lap || pg_temp.baris(r = 'OK:2026-03-02|2026-03-02|2026-03-01|300000|300000|320000',
    'Tepat 00.00 WIB Senin 2 Mar: hari dan pekan baru Rp300.000, bulan Rp320.000', r);
  r := pg_temp.coba(v_r, 'authenticated', pg_temp.sql_ringkas_lain(v_rt_p, '2026-02-28 16:59:59+00'));
  v_lap := v_lap || pg_temp.baris(r = 'OK:2026-02-28|2026-02-23|2026-02-01|1000|1000|1000',
    'Tepat 23.59.59 WIB Sabtu 28 Feb: Rp1.000 untuk hari, pekan, dan bulan Februari', r);
  r := pg_temp.coba(v_p, 'authenticated', pg_temp.sql_ringkas_lain(v_rt_p, '2026-03-01 17:00:00+00'));
  v_lap := v_lap || pg_temp.baris(r = 'OK:2026-03-02|2026-03-02|2026-03-01|0|0|0',
    'P tidak menghitung pribadinya sendiri sebagai "pribadi orang lain" (semua 0)', r);
  foreach v_x in array array['2026-03-01 16:59:59+00', '2026-03-01 17:00:00+00', '2026-02-28 16:59:59+00',
                             '2026-01-01 00:00:00+00', '2026-12-31 20:00:00+00', '2026-06-14 00:00:00+00'] loop
    r := pg_temp.coba(v_r, 'authenticated', format($q$
      select ((select h.hari_ini::text || '|' || h.awal_minggu::text || '|' || h.awal_bulan::text from private.hitung_ringkasan(%L, %L::timestamptz) h limit 1)
            = (select h.hari_ini::text || '|' || h.awal_minggu::text || '|' || h.awal_bulan::text from private.hitung_ringkasan_pribadi_lain(%L, %L::timestamptz) h))::text$q$,
      v_rt_p, v_x, v_rt_p, v_x));
    v_lap := v_lap || pg_temp.baris(r = 'OK:true', 'Batas hari/pekan/bulan sama persis dengan migrasi 8 pada ' || v_x, r);
  end loop;

  -- ---- Batas 1.000 transaksi menghitung SEMUA baris, termasuk pribadi yang tak terlihat
  select count(*) into v_n from public.transaksi where rumah_tangga_id = v_rt_p;
  insert into public.transaksi (rumah_tangga_id, kantong_id, jumlah, catatan, tanggal, dicatat_oleh, pribadi)
    select v_rt_p, v_kp1, 1, 'isi batas', v_hari, v_p, true from generate_series(1, 1000 - v_n);
  select count(*) into v_n from public.transaksi where rumah_tangga_id = v_rt_p;
  v_lap := v_lap || pg_temp.baris(v_n = 1000, 'Persiapan: rumah tangga P berisi 1.000 transaksi (kebanyakan pribadi P)', v_n::text);
  r := pg_temp.coba(v_r, 'authenticated', format('select (count(*) < 100)::text from public.transaksi where rumah_tangga_id = %L', v_rt_p));
  v_lap := v_lap || pg_temp.baris(r = 'OK:true', 'R hanya melihat sedikit transaksi (yang pribadi tersembunyi)', r);
  r := pg_temp.coba(v_r, 'authenticated', pg_temp.sql_tambah_pribadi(v_rt_p, v_kp1, '1000', 'ke-1001', v_hari, false));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:batas_transaksi', 'R ditolak batas 1.000 walau melihat jauh lebih sedikit (batas menghitung semua baris)', r);
  delete from public.transaksi where rumah_tangga_id = v_rt_p and catatan = 'isi batas';
  select count(*) into v_n from public.transaksi where rumah_tangga_id = v_rt_p;
  v_lap := v_lap || pg_temp.baris(v_n < 100, 'Pembersihan: baris pengisi batas dihapus', v_n::text);

  -- ---- Hapus kantong: transaksi pribadi di dalamnya ikut terhapus (perilaku yang diketahui)
  r := pg_temp.coba(v_p, 'authenticated', format($q$
    with x as (insert into public.kantong (rumah_tangga_id, nama, limit_bulanan) values (%L, 'Uji hapus', 100000) returning id) select id::text from x$q$, v_rt_p));
  if left(r, 3) <> 'OK:' then raise exception 'Persiapan gagal (kantong uji hapus): %', r; end if;
  v_kp3 := substr(r, 4)::uuid;
  r := pg_temp.coba(v_p, 'authenticated', pg_temp.sql_tambah_pribadi(v_rt_p, v_kp3, '7777', 'dalam kantong', v_hari, true));
  if left(r, 3) <> 'OK:' then raise exception 'Persiapan gagal (isi kantong uji hapus): %', r; end if;
  r := pg_temp.coba(v_r, 'authenticated', format($q$
    with x as (delete from public.kantong where id = %L returning 1) select count(*)::text from x$q$, v_kp3));
  v_lap := v_lap || pg_temp.baris(r = 'OK:1', 'R menghapus kantong yang berisi transaksi pribadi P (kantongnya terlihat R, isinya tidak)', r);
  select count(*) into v_n from public.transaksi where kantong_id = v_kp3;
  v_lap := v_lap || pg_temp.baris(v_n = 0, 'Transaksi pribadi di kantong itu ikut terhapus (aplikasi harus memperingatkan)', v_n::text);

  -- ---- Anggota dikeluarkan / akun dihapus: transaksi PRIBADI-nya ikut terhapus
  r := pg_temp.coba(v_r, 'authenticated', pg_temp.sql_tambah_pribadi(v_rt_p, v_kp1, '1100', 'R bersama', v_hari, false));
  if left(r, 3) <> 'OK:' then raise exception 'Persiapan gagal (R bersama): %', r; end if;
  r := pg_temp.coba(v_r, 'authenticated', pg_temp.sql_tambah_pribadi(v_rt_p, v_kp1, '2200', 'R pribadi', v_hari, true));
  if left(r, 3) <> 'OK:' then raise exception 'Persiapan gagal (R pribadi): %', r; end if;
  select count(*) into v_n from public.transaksi where dicatat_oleh = v_p and pribadi and rumah_tangga_id = v_rt_p;
  v_total_a := v_n;
  r := pg_temp.coba(v_p, 'authenticated', format('select public.keluarkan_anggota(%L, %L)::text', v_rt_p, v_r));
  v_lap := v_lap || pg_temp.baris(left(r, 3) = 'OK:', 'Pembuat P mengeluarkan R', r);
  select count(*) into v_n from public.transaksi where dicatat_oleh = v_r and pribadi;
  v_lap := v_lap || pg_temp.baris(v_n = 0, 'Transaksi pribadi R ikut terhapus saat R dikeluarkan', v_n::text);
  select count(*) into v_n from public.transaksi where dicatat_oleh = v_r and not pribadi;
  v_lap := v_lap || pg_temp.baris(v_n = 1, 'Transaksi BERSAMA R tetap ada (ditulis "mantan anggota" di layar)', v_n::text);
  select count(*) into v_n from public.transaksi where dicatat_oleh = v_p and pribadi and rumah_tangga_id = v_rt_p;
  v_lap := v_lap || pg_temp.baris(v_n = v_total_a, 'Transaksi pribadi P tidak terganggu', v_n::text || ' (seharusnya ' || v_total_a || ')');
  select count(*) into v_n from public.transaksi where dicatat_oleh = v_q and pribadi;
  v_lap := v_lap || pg_temp.baris(v_n = 1, 'Transaksi pribadi Q tidak terganggu', v_n::text);
  r := pg_temp.coba(v_r, 'authenticated', pg_temp.sql_lain(v_rt_p, v_hari - 1, v_hari));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:bukan_anggota', 'R yang sudah dikeluarkan tidak bisa lagi membaca angka pribadi rumah tangga P', r);

  -- Jaring kedua: pencatat dikosongkan database (akun dihapus: on delete set null).
  r := pg_temp.coba(v_p, 'authenticated', pg_temp.sql_tambah_pribadi(v_rt_p, v_kp1, '3300', 'yatim', v_hari, true));
  if left(r, 3) <> 'OK:' then raise exception 'Persiapan gagal (yatim): %', r; end if;
  v_x := substr(r, 4);
  update public.transaksi set dicatat_oleh = null where id = v_x::uuid;
  select count(*) into v_n from public.transaksi where id = v_x::uuid;
  v_lap := v_lap || pg_temp.baris(v_n = 0, 'Baris pribadi yang pencatatnya dikosongkan database ikut terhapus (tidak jadi baris yatim)', v_n::text);
  r := pg_temp.coba(v_q, 'authenticated', pg_temp.sql_tambah_pribadi(v_rt_p, v_kp1, '4400', 'Q dua', v_hari, true));
  if left(r, 3) <> 'OK:' then raise exception 'Persiapan gagal (Q dua): %', r; end if;
  r := pg_temp.coba(v_q, 'authenticated', pg_temp.sql_tambah_pribadi(v_rt_p, v_kp1, '5500', 'Q bersama', v_hari, false));
  if left(r, 3) <> 'OK:' then raise exception 'Persiapan gagal (Q bersama): %', r; end if;
  begin
    delete from auth.users where id = v_q;
    v_judul := 'ok';
  exception when others then
    v_judul := sqlerrm;
  end;
  v_lap := v_lap || pg_temp.baris(v_judul = 'ok', 'Menghapus akun Q (punya transaksi pribadi dan bersama) tidak menimbulkan galat', v_judul);
  select count(*) into v_n from public.transaksi where rumah_tangga_id = v_rt_p and catatan in ('milik Q', 'Q dua');
  v_lap := v_lap || pg_temp.baris(v_n = 0, 'Akun Q dihapus: semua transaksi pribadi Q ikut terhapus', v_n::text);
  select count(*) into v_n from public.transaksi where rumah_tangga_id = v_rt_p and catatan = 'Q bersama' and dicatat_oleh is null;
  v_lap := v_lap || pg_temp.baris(v_n = 1, 'Transaksi bersama Q tetap ada, pencatatnya kosong ("akun yang sudah dihapus")', v_n::text);
  select count(*) into v_n from public.transaksi where rumah_tangga_id = v_rt_p and pribadi and dicatat_oleh is null;
  v_lap := v_lap || pg_temp.baris(v_n = 0, 'Tidak ada baris pribadi tanpa pencatat yang tersisa di rumah tangga P', v_n::text);
  select count(*) into v_n from public.transaksi where dicatat_oleh = v_p and pribadi and rumah_tangga_id = v_rt_p;
  v_lap := v_lap || pg_temp.baris(v_n = v_total_a, 'Transaksi pribadi P tetap utuh setelah R dikeluarkan dan Q dihapus', v_n::text || ' (seharusnya ' || v_total_a || ')');
  r := pg_temp.coba(v_p, 'authenticated', pg_temp.sql_lain(v_rt_p, v_hari - 1, v_hari));
  v_lap := v_lap || pg_temp.baris(r = 'OK:-', 'P tidak lagi melihat angka pribadi orang lain (anggota lain sudah tiada)', r);

  -- =================================================================
  v_lap := v_lap || E'\n== 11. Akun pembuat dihapus ==\n';
  -- =================================================================
  select count(*) into v_total_a from public.transaksi where dicatat_oleh = v_a;
  v_lap := v_lap || pg_temp.baris(v_total_a > 0, 'Persiapan: A tercatat sebagai pencatat beberapa transaksi', v_total_a::text);
  select count(*) into v_n from public.transaksi where rumah_tangga_id = v_rt_a;
  v_x := v_n::text;

  -- Pembuat hilang: anggota lain diangkat (rumah tangga A: A, G, D)
  delete from auth.users where id = v_a;
  select count(*) into v_n from public.anggota_rumah_tangga where rumah_tangga_id = v_rt_a and peran = 'pembuat';
  v_lap := v_lap || pg_temp.baris(v_n = 1, 'Akun pembuat dihapus: tepat satu anggota lain diangkat jadi pembuat', v_n::text);
  select count(*) into v_n from public.anggota_rumah_tangga where rumah_tangga_id = v_rt_a;
  v_lap := v_lap || pg_temp.baris(v_n = 2, 'Anggota rumah tangga A yang tersisa: 2 orang', v_n::text);
  select count(*) into v_n from public.anggota_rumah_tangga where rumah_tangga_id = v_rt_a and peran = 'pembuat' and user_id in (v_g, v_d);
  v_lap := v_lap || pg_temp.baris(v_n = 1, 'Pembuat baru adalah salah satu anggota yang tersisa (G atau D)', v_n::text);

  select count(*) into v_n from public.transaksi where rumah_tangga_id = v_rt_a;
  v_lap := v_lap || pg_temp.baris(v_n::text = v_x, 'Akun pencatat dihapus: transaksi rumah tangga TIDAK ikut terhapus', v_n::text || ' (seharusnya ' || v_x || ')');
  select count(*) into v_n from public.transaksi where rumah_tangga_id = v_rt_a and dicatat_oleh is null;
  v_lap := v_lap || pg_temp.baris(v_n >= v_total_a, 'Transaksi akun yang dihapus kini tanpa pencatat (dicatat_oleh kosong)', v_n::text);

  -- =================================================================
  v_lap := v_lap || E'\n== 12. Ikon kantong (migrasi 13) ==\n';
  -- =================================================================
  -- Memakai rumah tangga P (kantong contoh, tanpa ikon) dan B (orang luar).
  select count(*) into v_n from public.kantong where rumah_tangga_id = v_rt_p and ikon is not null;
  v_lap := v_lap || pg_temp.baris(v_n = 0, 'Kantong yang dibuat tanpa menyebut ikon: ikon kosong (otomatis dari nama)', v_n::text);

  r := pg_temp.coba(v_p, 'authenticated', format($q$
    with x as (update public.kantong set ikon = 'mobil' where id = %L returning 1) select count(*)::text from x$q$, v_kp1));
  v_lap := v_lap || pg_temp.baris(r = 'OK:1', 'Anggota (P) memilih ikon untuk kantong rumah tangganya', r);
  select coalesce(ikon, 'null') into v_judul from public.kantong where id = v_kp1;
  v_lap := v_lap || pg_temp.baris(v_judul = 'mobil', 'Pilihan ikon tersimpan di database', v_judul);

  r := pg_temp.coba(v_p, 'authenticated', format($q$
    with x as (update public.kantong set ikon = 'roket' where id = %L returning 1) select count(*)::text from x$q$, v_kp1));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:23514:', 'Ikon di luar daftar ditolak database (check_violation)', r);

  r := pg_temp.coba(v_b, 'authenticated', format($q$
    with x as (update public.kantong set ikon = 'hati' where id = %L returning 1) select count(*)::text from x$q$, v_kp1));
  v_lap := v_lap || pg_temp.baris(r = 'OK:0', 'Orang luar (B) tidak bisa mengubah ikon kantong rumah tangga P (0 baris)', r);
  select coalesce(ikon, 'null') into v_judul from public.kantong where id = v_kp1;
  v_lap := v_lap || pg_temp.baris(v_judul = 'mobil', 'Ikon tetap "mobil" setelah percobaan orang luar dan nilai ngawur', v_judul);

  r := pg_temp.coba(null, 'anon', format($q$
    with x as (update public.kantong set ikon = 'hati' where id = %L returning 1) select count(*)::text from x$q$, v_kp1));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:42501:', 'anon ditolak mengubah ikon kantong', r);

  r := pg_temp.coba(v_p, 'authenticated', format($q$
    with x as (update public.kantong set ikon = null where id = %L returning 1) select count(*)::text from x$q$, v_kp1));
  select (ikon is null)::text into v_judul from public.kantong where id = v_kp1;
  v_lap := v_lap || pg_temp.baris(r = 'OK:1' and v_judul = 'true', 'Mengosongkan ikon (NULL) mengembalikan ke otomatis dari nama', r || ' / ' || v_judul);

  r := pg_temp.coba(v_p, 'authenticated', format($q$
    with x as (insert into public.kantong (rumah_tangga_id, nama, limit_bulanan, ikon) values (%L, 'Uji ikon', 1000, 'hati') returning 1) select count(*)::text from x$q$, v_rt_p));
  v_lap := v_lap || pg_temp.baris(r = 'OK:1', 'Kantong baru boleh dibuat langsung dengan ikon pilihan', r);

  v_lap := v_lap || pg_temp.baris(
    has_column_privilege('authenticated', 'public.kantong', 'ikon', 'insert')
    and has_column_privilege('authenticated', 'public.kantong', 'ikon', 'update')
    and not has_column_privilege('anon', 'public.kantong', 'ikon', 'select')
    and not has_column_privilege('anon', 'public.kantong', 'ikon', 'insert')
    and not has_column_privilege('anon', 'public.kantong', 'ikon', 'update'),
    'Izin kolom ikon: pengguna login boleh isi/ubah, anon tidak punya izin apa pun', 'izin kolom salah');
  select count(*) into v_n from pg_constraint where conrelid = 'public.kantong'::regclass and conname = 'kantong_ikon_valid';
  v_lap := v_lap || pg_temp.baris(v_n = 1, 'Constraint kantong_ikon_valid ada', v_n::text);

  -- =================================================================
  v_lap := v_lap || E'\n== 13. Fondasi impor (migrasi 14) ==\n';
  -- =================================================================
  -- Persiapan (admin): S menjadi anggota kedua rumah tangga P, dua kantong uji
  -- di P, satu kantong uji di B (orang luar bagi P).
  insert into auth.users (id, email) values (v_s, 'uji-s@uji.invalid');
  insert into public.anggota_rumah_tangga (rumah_tangga_id, user_id, peran) values (v_rt_p, v_s, 'anggota');
  insert into public.kantong (rumah_tangga_id, nama, limit_bulanan) values (v_rt_p, 'Uji impor satu', 100000) returning id into v_kk1;
  insert into public.kantong (rumah_tangga_id, nama, limit_bulanan) values (v_rt_p, 'Uji impor dua', 100000) returning id into v_kk2;
  insert into public.kantong (rumah_tangga_id, nama, limit_bulanan) values (v_rt_b, 'Uji impor luar', 100000) returning id into v_kb2;

  -- ---------- Struktur dan izin ----------
  select count(*) into v_n from pg_class
  where oid in ('public.sumber_email'::regclass, 'public.aturan_kata_kunci'::regclass, 'public.transaksi_masuk'::regclass)
    and relrowsecurity;
  v_lap := v_lap || pg_temp.baris(v_n = 3, 'RLS menyala di sumber_email, aturan_kata_kunci, dan transaksi_masuk', v_n::text);

  select count(*) into v_n
  from unnest(array['public.sumber_email', 'public.aturan_kata_kunci', 'public.transaksi_masuk']) t(nama),
       unnest(array['select', 'insert', 'update', 'delete']) h(hak)
  where has_table_privilege('anon', t.nama, h.hak);
  v_lap := v_lap || pg_temp.baris(v_n = 0, 'anon tidak diberi izin apa pun di tiga tabel baru (GRANT)', v_n::text);

  v_lap := v_lap || pg_temp.baris(
    not has_table_privilege('authenticated', 'public.transaksi_masuk', 'insert')
    and not has_column_privilege('authenticated', 'public.transaksi_masuk', 'kunci_unik', 'update')
    and not has_column_privilege('authenticated', 'public.transaksi_masuk', 'rumah_tangga_id', 'update')
    and not has_column_privilege('authenticated', 'public.transaksi', 'kunci_impor', 'insert')
    and not has_column_privilege('authenticated', 'public.transaksi', 'kunci_impor', 'update')
    and not has_column_privilege('authenticated', 'public.sumber_email', 'rumah_tangga_id', 'update')
    and not has_column_privilege('authenticated', 'public.aturan_kata_kunci', 'rumah_tangga_id', 'update'),
    'Pengguna login tak bisa menulis ke kotak masuk, mengisi sidik jari, atau memindahkan baris antar rumah tangga (GRANT)', 'izin kolom salah');

  select count(*) into v_n from pg_proc p
  where p.pronamespace = 'public'::regnamespace and p.proname in ('impor_transaksi', 'kategorikan_masuk')
    and p.prosecdef and p.proconfig @> array['search_path=""'];
  v_lap := v_lap || pg_temp.baris(v_n = 2, 'impor_transaksi dan kategorikan_masuk: security definer dengan search_path kosong', v_n::text);

  v_lap := v_lap || pg_temp.baris(
    not has_function_privilege('anon', 'public.impor_transaksi(uuid,jsonb)', 'execute')
    and not has_function_privilege('anon', 'public.kategorikan_masuk(uuid,uuid)', 'execute')
    and has_function_privilege('authenticated', 'public.impor_transaksi(uuid,jsonb)', 'execute')
    and has_function_privilege('authenticated', 'public.kategorikan_masuk(uuid,uuid)', 'execute')
    and not has_function_privilege('authenticated', 'private.batasi_jumlah_baris()', 'execute'),
    'Hanya pengguna login boleh menjalankan fungsi impor; fungsi pembatas (trigger) tidak bisa dijalankan langsung', 'izin fungsi salah');

  -- ---------- impor_transaksi: jalan bahagia ----------
  v_judul := jsonb_build_array(
    pg_temp.baris_impor('uji-impor-0001', v_hari - 1, 25000, 'indomaret', 'DANA', v_kk1),
    pg_temp.baris_impor('uji-impor-0002', v_hari, 40000, 'warung', 'OVO', v_kk2),
    pg_temp.baris_impor('uji-impor-0003', v_hari, 15000, 'toko x', 'DANA', null))::text;
  r := pg_temp.coba(v_p, 'authenticated', pg_temp.sql_impor(v_rt_p, v_judul));
  v_lap := v_lap || pg_temp.baris(r = 'OK:2|1|0', 'Impor 3 baris: 2 langsung jadi transaksi, 1 masuk kotak masuk, 0 dilewati', r);

  select count(*) into v_n from public.transaksi
  where rumah_tangga_id = v_rt_p and kunci_impor in ('uji-impor-0001', 'uji-impor-0002')
    and not pribadi and dicatat_oleh = v_p;
  v_lap := v_lap || pg_temp.baris(v_n = 2, 'Baris dengan kantong jadi transaksi BERSAMA atas nama pengimpor', v_n::text);
  select count(*) into v_n from public.transaksi
  where rumah_tangga_id = v_rt_p and kunci_impor = 'uji-impor-0001'
    and kantong_id = v_kk1 and jumlah = 25000 and catatan = 'indomaret' and tanggal = v_hari - 1;
  v_lap := v_lap || pg_temp.baris(v_n = 1, 'Isi transaksi hasil impor benar (kantong, jumlah, catatan, tanggal)', v_n::text);
  select count(*) into v_n from public.transaksi_masuk
  where rumah_tangga_id = v_rt_p and kunci_unik = 'uji-impor-0003'
    and sumber = 'DANA' and jumlah = 15000 and catatan = 'toko x' and tanggal = v_hari;
  v_lap := v_lap || pg_temp.baris(v_n = 1, 'Baris tanpa kantong masuk kotak masuk lengkap dengan sumbernya', v_n::text);

  r := pg_temp.coba(v_p, 'authenticated', pg_temp.sql_impor(v_rt_p, v_judul));
  v_lap := v_lap || pg_temp.baris(r = 'OK:0|0|3', 'Impor ulang baris yang sama: semuanya dilewati, tidak ada yang tergandakan', r);
  select count(*) into v_n from public.transaksi where rumah_tangga_id = v_rt_p and kunci_impor like 'uji-impor-%';
  select count(*) into v_total_a from public.transaksi_masuk where rumah_tangga_id = v_rt_p and kunci_unik like 'uji-impor-%';
  v_lap := v_lap || pg_temp.baris(v_n = 2 and v_total_a = 1, 'Setelah impor ulang: tetap 2 transaksi dan 1 baris kotak masuk', v_n || ' / ' || v_total_a);

  v_judul := jsonb_build_array(
    pg_temp.baris_impor('uji-impor-0004', v_hari, 1000, null, null, v_kk1),
    pg_temp.baris_impor('uji-impor-0004', v_hari, 1000, null, null, v_kk1))::text;
  r := pg_temp.coba(v_p, 'authenticated', pg_temp.sql_impor(v_rt_p, v_judul));
  v_lap := v_lap || pg_temp.baris(r = 'OK:1|0|1', 'Sidik jari kembar dalam satu panggilan: yang kedua dilewati', r);

  r := pg_temp.coba(v_p, 'authenticated', pg_temp.sql_impor(v_rt_p, '[]'));
  v_lap := v_lap || pg_temp.baris(r = 'OK:0|0|0', 'Larik kosong: tidak terjadi apa-apa dan bukan galat', r);

  -- ---------- impor_transaksi: baris tidak sah ditolak ----------
  foreach v_x in array array[
    'jumlah nol##[{"kunci":"uji-bad-0001","tanggal":"TGL","jumlah":0}]',
    'jumlah negatif##[{"kunci":"uji-bad-0001","tanggal":"TGL","jumlah":-5}]',
    'jumlah desimal##[{"kunci":"uji-bad-0001","tanggal":"TGL","jumlah":1.5}]',
    'jumlah berupa teks##[{"kunci":"uji-bad-0001","tanggal":"TGL","jumlah":"100"}]',
    'jumlah di atas Rp1 miliar##[{"kunci":"uji-bad-0001","tanggal":"TGL","jumlah":1000000001}]',
    'jumlah tidak ada##[{"kunci":"uji-bad-0001","tanggal":"TGL"}]',
    'tanggal besok##[{"kunci":"uji-bad-0001","tanggal":"BESOK","jumlah":1000}]',
    'tanggal bukan tanggal (bulan 13)##[{"kunci":"uji-bad-0001","tanggal":"2026-13-45","jumlah":1000}]',
    'tanggal sebelum tahun 2000##[{"kunci":"uji-bad-0001","tanggal":"1999-12-31","jumlah":1000}]',
    'tanggal tidak ada##[{"kunci":"uji-bad-0001","jumlah":1000}]',
    'sidik jari terlalu pendek##[{"kunci":"abc","tanggal":"TGL","jumlah":1000}]',
    'sidik jari berisi spasi##[{"kunci":"uji bad 0001","tanggal":"TGL","jumlah":1000}]',
    'sidik jari tidak ada##[{"tanggal":"TGL","jumlah":1000}]',
    'kantong_id bukan uuid##[{"kunci":"uji-bad-0001","tanggal":"TGL","jumlah":1000,"kantong_id":"bukan-uuid"}]',
    'catatan berisi baris baru##[{"kunci":"uji-bad-0001","tanggal":"TGL","jumlah":1000,"catatan":"a\nb"}]',
    'catatan berisi spasi lebar-nol##[{"kunci":"uji-bad-0001","tanggal":"TGL","jumlah":1000,"catatan":"a\u200bb"}]',
    'catatan 101 karakter##[{"kunci":"uji-bad-0001","tanggal":"TGL","jumlah":1000,"catatan":"X101"}]',
    'catatan bukan teks##[{"kunci":"uji-bad-0001","tanggal":"TGL","jumlah":1000,"catatan":123}]',
    'sumber 41 karakter##[{"kunci":"uji-bad-0001","tanggal":"TGL","jumlah":1000,"sumber":"S41"}]',
    'baris bukan objek##["x"]',
    'bukan larik (objek)##{"kunci":"uji-bad-0001","tanggal":"TGL","jumlah":1000}'
  ] loop
    r := pg_temp.coba(v_p, 'authenticated', pg_temp.sql_impor(v_rt_p,
      replace(replace(replace(replace(split_part(v_x, '##', 2),
        'TGL', v_hari::text), 'BESOK', (v_hari + 1)::text),
        'X101', repeat('x', 101)), 'S41', repeat('s', 41))));
    v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:baris_tidak_valid', 'Impor ditolak: ' || split_part(v_x, '##', 1), r);
  end loop;

  v_judul := jsonb_build_array(
    pg_temp.baris_impor('uji-impor-0005', v_hari, 1000, null, null, v_kk1),
    pg_temp.baris_impor('uji-impor-0006', v_hari, 0, null, null, v_kk1))::text;
  r := pg_temp.coba(v_p, 'authenticated', pg_temp.sql_impor(v_rt_p, v_judul));
  select count(*) into v_n from public.transaksi where rumah_tangga_id = v_rt_p and kunci_impor = 'uji-impor-0005';
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:baris_tidak_valid' and v_n = 0, 'Semua atau tidak sama sekali: satu baris tidak sah membatalkan baris sah di sebelahnya', r || ' / ' || v_n);

  v_judul := jsonb_build_array(pg_temp.baris_impor('uji-impor-0007', v_hari, 1000, null, null, v_kb2))::text;
  r := pg_temp.coba(v_p, 'authenticated', pg_temp.sql_impor(v_rt_p, v_judul));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:kantong_tidak_ditemukan', 'Impor ke kantong milik rumah tangga LAIN ditolak', r);

  -- ---------- impor_transaksi: siapa yang boleh ----------
  v_judul := jsonb_build_array(pg_temp.baris_impor('uji-impor-0008', v_hari, 1000, null, null, null))::text;
  r := pg_temp.coba(v_b, 'authenticated', pg_temp.sql_impor(v_rt_p, v_judul));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:bukan_anggota', 'Orang luar (B) tidak bisa mengimpor ke rumah tangga P', r);
  r := pg_temp.coba(v_p, 'authenticated', pg_temp.sql_impor(gen_random_uuid(), v_judul));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:bukan_anggota', 'Rumah tangga yang tidak ada dijawab sama persis (bukan_anggota)', r);
  r := pg_temp.coba(null, 'anon', pg_temp.sql_impor(v_rt_p, v_judul));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:42501:', 'anon ditolak menjalankan impor_transaksi', r);
  r := pg_temp.coba(v_p, 'authenticated', pg_temp.sql_impor(v_rt_p, v_judul), format('{"sub":"%s","is_anonymous":true}', v_p));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:akun_anonim', 'Akun anonim ditolak menjalankan impor_transaksi', r);
  r := pg_temp.coba(null, 'authenticated', pg_temp.sql_impor(v_rt_p, v_judul));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:belum_login', 'Tanpa login (role authenticated tanpa sub) ditolak', r);
  select count(*) into v_n from public.transaksi_masuk where kunci_unik = 'uji-impor-0008';
  v_lap := v_lap || pg_temp.baris(v_n = 0, 'Percobaan orang luar/anon tidak meninggalkan baris apa pun', v_n::text);

  -- ---------- impor_transaksi: batas ----------
  select jsonb_agg(pg_temp.baris_impor('uji-banyak-' || lpad(g::text, 4, '0'), v_hari, 1000, null, null, v_kk1))::text
    into v_judul from generate_series(1, 201) g;
  r := pg_temp.coba(v_p, 'authenticated', pg_temp.sql_impor(v_rt_p, v_judul));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:terlalu_banyak_baris', 'Satu panggilan impor paling banyak 200 baris (201 ditolak)', r);
  select jsonb_agg(pg_temp.baris_impor('uji-banyak-' || lpad(g::text, 4, '0'), v_hari, 1000, null, null, v_kk1))::text
    into v_judul from generate_series(1, 200) g;
  r := pg_temp.coba(v_p, 'authenticated', pg_temp.sql_impor(v_rt_p, v_judul));
  v_lap := v_lap || pg_temp.baris(r = 'OK:200|0|0', 'Tepat 200 baris diterima', r);
  delete from public.transaksi where rumah_tangga_id = v_rt_p and kunci_impor like 'uji-banyak-%';

  select count(*) into v_n from public.transaksi_masuk where rumah_tangga_id = v_rt_p;
  insert into public.transaksi_masuk (rumah_tangga_id, jumlah, tanggal, kunci_unik)
    select v_rt_p, 1000, v_hari, 'uji-isi-' || lpad(g::text, 4, '0') from generate_series(1, 299 - v_n) g;
  select count(*) into v_n from public.transaksi_masuk where rumah_tangga_id = v_rt_p;
  v_judul := jsonb_build_array(
    pg_temp.baris_impor('uji-impor-0009', v_hari, 1000, null, null, null),
    pg_temp.baris_impor('uji-impor-0010', v_hari, 1000, null, null, null))::text;
  r := pg_temp.coba(v_p, 'authenticated', pg_temp.sql_impor(v_rt_p, v_judul));
  select count(*) into v_total_a from public.transaksi_masuk where rumah_tangga_id = v_rt_p;
  v_lap := v_lap || pg_temp.baris(v_n = 299 and r = 'ERR:P0001:batas_kotak_masuk' and v_total_a = 299,
    'Kotak masuk penuh (maks 300): impor 2 baris saat sisa 1 ditolak seluruhnya, tanpa sisa setengah jadi', r || ' / ' || v_n || ' -> ' || v_total_a);
  delete from public.transaksi_masuk where rumah_tangga_id = v_rt_p and kunci_unik like 'uji-isi-%';

  -- ---------- kategorikan_masuk ----------
  select id into v_inbox from public.transaksi_masuk where rumah_tangga_id = v_rt_p and kunci_unik = 'uji-impor-0003';
  r  := pg_temp.coba(v_b, 'authenticated', format($q$select public.kategorikan_masuk(%L, %L)::text$q$, v_inbox, v_kk1));
  r2 := pg_temp.coba(v_b, 'authenticated', format($q$select public.kategorikan_masuk(%L, %L)::text$q$, gen_random_uuid(), v_kk1));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:tidak_ditemukan' and r2 = r, 'Orang luar (B): baris milik rumah tangga P dijawab SAMA dengan id yang tidak ada', r || ' / ' || r2);

  r := pg_temp.coba(v_s, 'authenticated', format($q$select public.kategorikan_masuk(%L, %L)::text$q$, v_inbox, v_kb2));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:kantong_tidak_ditemukan', 'Kantong milik rumah tangga lain ditolak saat mengategorikan', r);
  r := pg_temp.coba(v_s, 'authenticated', format($q$select public.kategorikan_masuk(%L, null)::text$q$, v_inbox));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:kantong_tidak_ditemukan', 'Kantong kosong (null) ditolak saat mengategorikan', r);
  select count(*) into v_n from public.transaksi_masuk where id = v_inbox;
  v_lap := v_lap || pg_temp.baris(v_n = 1, 'Penolakan tadi tidak menghapus baris kotak masuk', v_n::text);

  r := pg_temp.coba(null, 'anon', format($q$select public.kategorikan_masuk(%L, %L)::text$q$, v_inbox, v_kk1));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:42501:', 'anon ditolak menjalankan kategorikan_masuk', r);
  r := pg_temp.coba(v_s, 'authenticated', format($q$select public.kategorikan_masuk(%L, %L)::text$q$, v_inbox, v_kk1), format('{"sub":"%s","is_anonymous":true}', v_s));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:akun_anonim', 'Akun anonim ditolak menjalankan kategorikan_masuk', r);
  r := pg_temp.coba(null, 'authenticated', format($q$select public.kategorikan_masuk(%L, %L)::text$q$, v_inbox, v_kk1));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:belum_login', 'Tanpa login ditolak menjalankan kategorikan_masuk', r);

  r := pg_temp.coba(v_s, 'authenticated', format($q$select public.kategorikan_masuk(%L, %L)::text$q$, v_inbox, v_kk1));
  v_lap := v_lap || pg_temp.baris(left(r, 3) = 'OK:', 'Anggota lain (S) mengategorikan baris kotak masuk yang diimpor P', r);
  v_tr := case when left(r, 3) = 'OK:' then substr(r, 4)::uuid end;
  select count(*) into v_n from public.transaksi
  where id = v_tr and rumah_tangga_id = v_rt_p and kantong_id = v_kk1 and jumlah = 15000
    and catatan = 'toko x' and tanggal = v_hari and kunci_impor = 'uji-impor-0003'
    and dicatat_oleh = v_s and not pribadi;
  v_lap := v_lap || pg_temp.baris(v_n = 1, 'Transaksi baru benar: isi dari kotak masuk, bersama, pencatatnya S, sidik jari terbawa', v_n::text);
  select count(*) into v_n from public.transaksi_masuk where id = v_inbox;
  v_lap := v_lap || pg_temp.baris(v_n = 0, 'Baris kotak masuk hilang setelah dikategorikan', v_n::text);
  r := pg_temp.coba(v_s, 'authenticated', format($q$select public.kategorikan_masuk(%L, %L)::text$q$, v_inbox, v_kk1));
  v_lap := v_lap || pg_temp.baris(r = 'ERR:P0001:tidak_ditemukan', 'Mengategorikan baris yang sama dua kali: yang kedua tidak_ditemukan', r);
  v_judul := jsonb_build_array(pg_temp.baris_impor('uji-impor-0003', v_hari, 15000, 'toko x', 'DANA', null))::text;
  r := pg_temp.coba(v_p, 'authenticated', pg_temp.sql_impor(v_rt_p, v_judul));
  select count(*) into v_n from public.transaksi_masuk where rumah_tangga_id = v_rt_p and kunci_unik = 'uji-impor-0003';
  v_lap := v_lap || pg_temp.baris(r = 'OK:0|0|1' and v_n = 0, 'Impor ulang baris yang sudah dikategorikan: dilewati, tidak muncul lagi di kotak masuk', r || ' / ' || v_n);

  -- Jaring pengaman kedua: database sendiri menolak sidik jari kembar
  -- (walau fungsi impor sudah memeriksa lebih dulu).
  r := pg_temp.coba(null, 'postgres', format($q$insert into public.transaksi (rumah_tangga_id, kantong_id, jumlah, tanggal, kunci_impor) values (%L, %L, 1000, %L, 'uji-impor-0001')$q$, v_rt_p, v_kk1, v_hari));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:23505:', 'Database menolak sidik jari impor kembar di tabel transaksi (indeks unik)', r);

  -- ---------- Kotak masuk: RLS ----------
  v_judul := jsonb_build_array(
    pg_temp.baris_impor('uji-masuk-0001', v_hari, 5000, 'a', 'DANA', null),
    pg_temp.baris_impor('uji-masuk-0002', v_hari, 6000, 'b', 'DANA', null),
    pg_temp.baris_impor('uji-masuk-0003', v_hari, 7000, 'c', 'OVO', null))::text;
  r := pg_temp.coba(v_p, 'authenticated', pg_temp.sql_impor(v_rt_p, v_judul));
  v_lap := v_lap || pg_temp.baris(r = 'OK:0|3|0', 'Persiapan: tiga baris baru di kotak masuk', r);
  r := pg_temp.coba(null, 'postgres', format($q$insert into public.transaksi_masuk (rumah_tangga_id, jumlah, tanggal, kunci_unik) values (%L, 1000, %L, 'uji-masuk-0003')$q$, v_rt_p, v_hari));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:23505:', 'Database menolak sidik jari kembar di kotak masuk (unique)', r);

  r := pg_temp.coba(v_s, 'authenticated', $q$select count(*)::text from public.transaksi_masuk where kunci_unik like 'uji-masuk-%'$q$);
  v_lap := v_lap || pg_temp.baris(r = 'OK:3', 'Anggota lain (S) melihat kotak masuk rumah tangganya', r);
  r := pg_temp.coba(v_b, 'authenticated', $q$select count(*)::text from public.transaksi_masuk where kunci_unik like 'uji-masuk-%'$q$);
  v_lap := v_lap || pg_temp.baris(r = 'OK:0', 'Orang luar (B) tidak melihat satu baris pun kotak masuk rumah tangga P', r);
  r := pg_temp.coba(null, 'anon', $q$select count(*)::text from public.transaksi_masuk$q$);
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:42501:', 'anon ditolak membaca kotak masuk', r);

  r := pg_temp.coba(v_b, 'authenticated', $q$with x as (update public.transaksi_masuk set jumlah = 1 where kunci_unik = 'uji-masuk-0001' returning 1) select count(*)::text from x$q$);
  v_lap := v_lap || pg_temp.baris(r = 'OK:0', 'Orang luar tidak bisa mengubah baris kotak masuk P (0 baris)', r);
  r := pg_temp.coba(v_b, 'authenticated', $q$with x as (delete from public.transaksi_masuk where kunci_unik = 'uji-masuk-0001' returning 1) select count(*)::text from x$q$);
  v_lap := v_lap || pg_temp.baris(r = 'OK:0', 'Orang luar tidak bisa menghapus baris kotak masuk P (0 baris)', r);
  r := pg_temp.coba(v_p, 'authenticated', format($q$insert into public.transaksi_masuk (rumah_tangga_id, jumlah, tanggal, kunci_unik) values (%L, 1000, %L, 'uji-langsung-01')$q$, v_rt_p, v_hari));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:42501:', 'Anggota tidak bisa memasukkan baris ke kotak masuk langsung lewat tabel (harus lewat impor_transaksi)', r);
  r := pg_temp.coba(v_p, 'authenticated', format($q$insert into public.transaksi (rumah_tangga_id, kantong_id, jumlah, tanggal, kunci_impor) values (%L, %L, 1000, %L, 'uji-langsung-02')$q$, v_rt_p, v_kk1, v_hari));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:42501:', 'Anggota tidak bisa mengisi sidik jari impor langsung di tabel transaksi', r);

  r := pg_temp.coba(v_p, 'authenticated', $q$with x as (update public.transaksi_masuk set jumlah = 5500, catatan = 'diperbaiki' where kunci_unik = 'uji-masuk-0001' returning 1) select count(*)::text from x$q$);
  select count(*) into v_n from public.transaksi_masuk where kunci_unik = 'uji-masuk-0001' and jumlah = 5500 and catatan = 'diperbaiki';
  v_lap := v_lap || pg_temp.baris(r = 'OK:1' and v_n = 1, 'Anggota boleh mengoreksi jumlah dan catatan baris kotak masuk', r || ' / ' || v_n);
  r := pg_temp.coba(v_p, 'authenticated', $q$with x as (update public.transaksi_masuk set jumlah = 0 where kunci_unik = 'uji-masuk-0001' returning 1) select count(*)::text from x$q$);
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:23514:', 'Koreksi jumlah Rp0 ditolak', r);
  r := pg_temp.coba(v_p, 'authenticated', format($q$with x as (update public.transaksi_masuk set tanggal = %L where kunci_unik = 'uji-masuk-0001' returning 1) select count(*)::text from x$q$, v_hari + 1));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:23514:', 'Koreksi tanggal ke masa depan ditolak', r);
  r := pg_temp.coba(v_p, 'authenticated', $q$with x as (update public.transaksi_masuk set kunci_unik = 'uji-curang-0001' where kunci_unik = 'uji-masuk-0001' returning 1) select count(*)::text from x$q$);
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:42501:', 'Sidik jari baris kotak masuk tidak bisa diubah', r);
  r := pg_temp.coba(v_p, 'authenticated', format($q$with x as (update public.transaksi_masuk set rumah_tangga_id = %L where kunci_unik = 'uji-masuk-0001' returning 1) select count(*)::text from x$q$, v_rt_b));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:42501:', 'Baris kotak masuk tidak bisa dipindah ke rumah tangga lain', r);

  r := pg_temp.coba(v_s, 'authenticated', $q$with x as (delete from public.transaksi_masuk where kunci_unik = 'uji-masuk-0002' returning 1) select count(*)::text from x$q$);
  v_lap := v_lap || pg_temp.baris(r = 'OK:1', 'Anggota lain (S) boleh membuang baris kotak masuk (bukan transaksi sungguhan)', r);

  -- ---------- Sumber email ----------
  r := pg_temp.coba(v_p, 'authenticated', pg_temp.sql_sumber(v_rt_p, 'DANA', 'no-reply@dana.id'));
  v_lap := v_lap || pg_temp.baris(r = 'OK:1', 'Anggota menambah sumber email (DANA, no-reply@dana.id)', r);
  r := pg_temp.coba(v_p, 'authenticated', pg_temp.sql_sumber(v_rt_p, 'OVO', 'ovo.id'));
  v_lap := v_lap || pg_temp.baris(r = 'OK:1', 'Sumber boleh berupa domain saja (ovo.id)', r);
  r := pg_temp.coba(v_p, 'authenticated', pg_temp.sql_sumber(v_rt_p, 'DANA dua', 'no-reply@dana.id'));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:23505:', 'Alamat sumber kembar di satu rumah tangga ditolak', r);
  r := pg_temp.coba(v_p, 'authenticated', pg_temp.sql_sumber(v_rt_p, 'X', 'No-Reply@Dana.id'));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:23514:', 'Alamat berhuruf besar ditolak (harus huruf kecil)', r);
  r := pg_temp.coba(v_p, 'authenticated', pg_temp.sql_sumber(v_rt_p, 'X', 'bukan alamat'));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:23514:', 'Alamat berisi spasi ditolak', r);
  r := pg_temp.coba(v_p, 'authenticated', pg_temp.sql_sumber(v_rt_p, 'X', 'a@b'));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:23514:', 'Alamat tanpa titik domain ditolak', r);
  r := pg_temp.coba(v_p, 'authenticated', pg_temp.sql_sumber(v_rt_p, '   ', 'ok.example.com'));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:23514:', 'Nama sumber yang hanya spasi ditolak', r);
  r := pg_temp.coba(v_p, 'authenticated', pg_temp.sql_sumber(v_rt_p, E'a\nb', 'ok.example.com'));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:23514:', 'Nama sumber berisi baris baru ditolak', r);
  r := pg_temp.coba(v_p, 'authenticated', pg_temp.sql_sumber(v_rt_p, repeat('n', 41), 'ok.example.com'));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:23514:', 'Nama sumber 41 karakter ditolak (maks 40)', r);

  r := pg_temp.coba(v_s, 'authenticated', format($q$select count(*)::text from public.sumber_email where rumah_tangga_id = %L$q$, v_rt_p));
  v_lap := v_lap || pg_temp.baris(r = 'OK:2', 'Anggota lain (S) melihat sumber email rumah tangganya', r);
  r := pg_temp.coba(v_b, 'authenticated', format($q$select count(*)::text from public.sumber_email where rumah_tangga_id = %L$q$, v_rt_p));
  v_lap := v_lap || pg_temp.baris(r = 'OK:0', 'Orang luar (B) tidak melihat sumber email rumah tangga P', r);
  r := pg_temp.coba(v_b, 'authenticated', pg_temp.sql_sumber(v_rt_p, 'Palsu', 'palsu.example.com'));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:42501:', 'Orang luar tidak bisa menambah sumber ke rumah tangga P', r);
  r := pg_temp.coba(v_b, 'authenticated', format($q$with x as (update public.sumber_email set nama = 'Diubah' where rumah_tangga_id = %L returning 1) select count(*)::text from x$q$, v_rt_p));
  v_lap := v_lap || pg_temp.baris(r = 'OK:0', 'Orang luar tidak bisa mengubah sumber P (0 baris)', r);
  r := pg_temp.coba(v_b, 'authenticated', format($q$with x as (delete from public.sumber_email where rumah_tangga_id = %L returning 1) select count(*)::text from x$q$, v_rt_p));
  v_lap := v_lap || pg_temp.baris(r = 'OK:0', 'Orang luar tidak bisa menghapus sumber P (0 baris)', r);
  r := pg_temp.coba(null, 'anon', pg_temp.sql_sumber(v_rt_p, 'Anon', 'anon.example.com'));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:42501:', 'anon ditolak menambah sumber', r);
  r := pg_temp.coba(v_s, 'authenticated', format($q$with x as (update public.sumber_email set nama = 'DANA baru' where rumah_tangga_id = %L and alamat = 'no-reply@dana.id' returning 1) select count(*)::text from x$q$, v_rt_p));
  v_lap := v_lap || pg_temp.baris(r = 'OK:1', 'Anggota lain (S) boleh mengubah nama sumber', r);
  r := pg_temp.coba(v_s, 'authenticated', format($q$with x as (update public.sumber_email set rumah_tangga_id = %L where rumah_tangga_id = %L returning 1) select count(*)::text from x$q$, v_rt_b, v_rt_p));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:42501:', 'Sumber tidak bisa dipindah ke rumah tangga lain', r);

  insert into public.sumber_email (rumah_tangga_id, nama, alamat)
    select v_rt_p, 'Isi ' || g, 'isi' || g || '.example.com' from generate_series(1, 18) g;
  select count(*) into v_n from public.sumber_email where rumah_tangga_id = v_rt_p;
  r := pg_temp.coba(v_p, 'authenticated', pg_temp.sql_sumber(v_rt_p, 'Kelebihan', 'lebih.example.com'));
  v_lap := v_lap || pg_temp.baris(v_n = 20 and r = 'ERR:P0001:batas_sumber', 'Sumber ke-21 ditolak (batas 20)', v_n || ' / ' || r);

  r := pg_temp.coba(v_s, 'authenticated', format($q$with x as (delete from public.sumber_email where rumah_tangga_id = %L and alamat = 'ovo.id' returning 1) select count(*)::text from x$q$, v_rt_p));
  v_lap := v_lap || pg_temp.baris(r = 'OK:1', 'Anggota boleh menghapus sumber', r);

  -- ---------- Aturan kata kunci ----------
  r := pg_temp.coba(v_p, 'authenticated', pg_temp.sql_aturan(v_rt_p, 'indomaret', v_kk1));
  v_lap := v_lap || pg_temp.baris(r = 'OK:1', 'Anggota menambah aturan "indomaret" -> kantong uji satu', r);
  r := pg_temp.coba(v_p, 'authenticated', pg_temp.sql_aturan(v_rt_p, 'indomaret', v_kk2));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:23505:', 'Kata kunci kembar di satu rumah tangga ditolak', r);
  r := pg_temp.coba(v_p, 'authenticated', pg_temp.sql_aturan(v_rt_p, 'Alfamart', v_kk1));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:23514:', 'Kata kunci berhuruf besar ditolak (harus huruf kecil)', r);
  r := pg_temp.coba(v_p, 'authenticated', pg_temp.sql_aturan(v_rt_p, 'a', v_kk1));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:23514:', 'Kata kunci 1 huruf ditolak (minimal 2)', r);
  r := pg_temp.coba(v_p, 'authenticated', pg_temp.sql_aturan(v_rt_p, ' toko', v_kk1));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:23514:', 'Kata kunci berspasi di tepi ditolak', r);
  r := pg_temp.coba(v_p, 'authenticated', pg_temp.sql_aturan(v_rt_p, repeat('k', 41), v_kk1));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:23514:', 'Kata kunci 41 karakter ditolak (maks 40)', r);
  r := pg_temp.coba(v_p, 'authenticated', pg_temp.sql_aturan(v_rt_p, 'warung', v_kb2));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:23503:', 'Aturan menuju kantong rumah tangga LAIN ditolak (kunci gabungan)', r);

  r := pg_temp.coba(v_s, 'authenticated', format($q$select count(*)::text from public.aturan_kata_kunci where rumah_tangga_id = %L$q$, v_rt_p));
  v_lap := v_lap || pg_temp.baris(r = 'OK:1', 'Anggota lain (S) melihat aturan rumah tangganya', r);
  r := pg_temp.coba(v_b, 'authenticated', format($q$select count(*)::text from public.aturan_kata_kunci where rumah_tangga_id = %L$q$, v_rt_p));
  v_lap := v_lap || pg_temp.baris(r = 'OK:0', 'Orang luar (B) tidak melihat aturan rumah tangga P', r);
  r := pg_temp.coba(v_b, 'authenticated', pg_temp.sql_aturan(v_rt_p, 'palsu', v_kk1));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:42501:', 'Orang luar tidak bisa menambah aturan ke rumah tangga P', r);
  r := pg_temp.coba(v_b, 'authenticated', format($q$with x as (delete from public.aturan_kata_kunci where rumah_tangga_id = %L returning 1) select count(*)::text from x$q$, v_rt_p));
  v_lap := v_lap || pg_temp.baris(r = 'OK:0', 'Orang luar tidak bisa menghapus aturan P (0 baris)', r);
  r := pg_temp.coba(null, 'anon', pg_temp.sql_aturan(v_rt_p, 'anon', v_kk1));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:42501:', 'anon ditolak menambah aturan', r);
  r := pg_temp.coba(v_s, 'authenticated', format($q$with x as (update public.aturan_kata_kunci set kantong_id = %L where rumah_tangga_id = %L and kata_kunci = 'indomaret' returning 1) select count(*)::text from x$q$, v_kk2, v_rt_p));
  v_lap := v_lap || pg_temp.baris(r = 'OK:1', 'Anggota lain (S) boleh mengarahkan aturan ke kantong lain di rumah tangganya', r);
  r := pg_temp.coba(v_s, 'authenticated', format($q$with x as (update public.aturan_kata_kunci set kantong_id = %L where rumah_tangga_id = %L and kata_kunci = 'indomaret' returning 1) select count(*)::text from x$q$, v_kb2, v_rt_p));
  v_lap := v_lap || pg_temp.baris(left(r, 10) = 'ERR:23503:', 'Aturan tidak bisa dialihkan ke kantong rumah tangga lain', r);

  insert into public.kantong (rumah_tangga_id, nama, limit_bulanan) values (v_rt_p, 'Uji hapus kantong', 1000) returning id into v_kk3;
  insert into public.aturan_kata_kunci (rumah_tangga_id, kata_kunci, kantong_id) values (v_rt_p, 'ikut-hilang', v_kk3);
  delete from public.kantong where id = v_kk3;
  select count(*) into v_n from public.aturan_kata_kunci where rumah_tangga_id = v_rt_p and kata_kunci = 'ikut-hilang';
  v_lap := v_lap || pg_temp.baris(v_n = 0, 'Kantong dihapus: aturan yang menuju kantong itu ikut hilang', v_n::text);

  insert into public.aturan_kata_kunci (rumah_tangga_id, kata_kunci, kantong_id)
    select v_rt_p, 'kata' || lpad(g::text, 4, '0'), v_kk1 from generate_series(1, 99) g;
  select count(*) into v_n from public.aturan_kata_kunci where rumah_tangga_id = v_rt_p;
  r := pg_temp.coba(v_p, 'authenticated', pg_temp.sql_aturan(v_rt_p, 'kelebihan', v_kk1));
  v_lap := v_lap || pg_temp.baris(v_n = 100 and r = 'ERR:P0001:batas_aturan', 'Aturan ke-101 ditolak (batas 100)', v_n || ' / ' || r);

  select count(*) into v_n from public.transaksi where kunci_impor is not null and pribadi;
  v_lap := v_lap || pg_temp.baris(v_n = 0, 'Tidak ada transaksi hasil impor yang bertanda pribadi (impor selalu bersama)', v_n::text);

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
