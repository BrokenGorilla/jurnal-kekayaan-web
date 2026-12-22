// Alat bersama untuk "Server Action" (fungsi yang jalan di server saat
// formulir dikirim). File ini TIDAK berisi kode rahasia, hanya aturan kecil.

// Hasil yang dikembalikan sebuah aksi ke formulir untuk ditampilkan.
export type HasilAksi = {
  galat?: string; // pesan kesalahan (merah)
  sukses?: string; // pesan berhasil (hijau)
  // Isian yang tadi diketik, supaya tidak hilang saat ada galat.
  nilai?: Record<string, string>;
};

export const PESAN_UMUM = "Terjadi masalah. Coba lagi beberapa saat lagi.";

const POLA_UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Apakah teks ini berbentuk uuid (nomor identitas)? Kita periksa sebelum
// mengirim ke database agar ketikan ngawur tidak jadi error teknis.
export function adalahUuid(nilai: unknown): nilai is string {
  return typeof nilai === "string" && POLA_UUID.test(nilai);
}

// Mengambil satu isian formulir sebagai teks (kosong kalau tidak ada).
export function ambilTeks(formData: FormData, nama: string): string {
  return String(formData.get(nama) ?? "");
}

// Menerjemahkan error dari database ke bahasa Indonesia yang ramah.
// Fungsi di database (migrasi 3) melempar kata kunci seperti
// "kode_sudah_dipakai" di bagian `message`. Pesan teknis aslinya
// SENGAJA tidak ditampilkan ke pengguna.
export function terjemahkanGalatDb(error: {
  code?: string;
  message?: string;
}): string {
  switch (error.message) {
    case "belum_login":
      return "Sesi Anda berakhir. Silakan masuk lagi.";
    case "nama_tidak_valid":
      return "Nama harus 1 sampai 60 karakter dan tanpa karakter tak terlihat.";
    case "bukan_pembuat":
      return "Hanya pembuat rumah tangga yang boleh melakukan ini.";
    case "bukan_anggota":
      return "Anda bukan anggota rumah tangga ini.";
    case "rumah_tangga_penuh":
      return "Rumah tangga ini sudah penuh (maksimal 4 anggota).";
    case "kode_tidak_valid":
      return "Kode tidak ditemukan. Periksa lagi ketikan Anda.";
    case "kode_sudah_dipakai":
      return "Kode ini sudah dipakai. Minta kode baru kepada pembuat rumah tangga.";
    case "kode_kedaluwarsa":
      return "Kode ini sudah kedaluwarsa (berlaku 7 hari). Minta kode baru kepada pembuat rumah tangga.";
    case "sudah_anggota":
      return "Anda sudah menjadi anggota rumah tangga ini.";
    case "akun_anonim":
      return "Akun tamu (anonim) tidak boleh memakai fitur ini. Silakan daftar dengan email.";
    case "terlalu_banyak_percobaan":
      return "Terlalu banyak kode yang salah. Tunggu sekitar 15 menit, lalu coba lagi.";
    case "sudah_punya_rumah_tangga":
      return "Anda sudah menjadi anggota sebuah rumah tangga. Satu akun hanya boleh berada di satu rumah tangga. Kalau ingin pindah, minta pembuat rumah tangga lama mengeluarkan Anda dulu.";
    case "terlalu_banyak_kode":
      return "Sudah ada 5 kode yang aktif. Batalkan satu kode atau tunggu sampai terpakai/kedaluwarsa.";
    case "batas_kantong":
      return "Jumlah kantong sudah mencapai batas maksimal (50).";
    case "tidak_bisa_keluarkan_diri":
      return "Anda tidak bisa mengeluarkan diri sendiri dari sini.";
    case "anggota_tidak_ditemukan":
      return "Anggota tidak ditemukan. Mungkin sudah dikeluarkan; muat ulang halaman.";
    case "batas_transaksi":
      return "Rumah tangga ini sudah mencapai batas 1.000 transaksi. Hapus transaksi lama dulu.";
    case "kolom_terkunci":
      return "Kolom itu tidak boleh diubah.";
    case "rentang_tidak_valid":
      return "Rentang tanggal laporan tidak valid. Muat ulang halaman.";
    case "sudah_ada_kantong":
      return "Rumah tangga ini sudah punya kantong. Contoh hanya bisa dipakai saat belum ada kantong.";
    // Impor dan kotak masuk (migrasi 14).
    case "tidak_ditemukan":
      return "Transaksi ini sudah tidak ada di kotak masuk. Mungkin sudah dikategorikan atau dibuang anggota lain; muat ulang halaman.";
    case "kantong_tidak_ditemukan":
      return "Kantong tidak ditemukan di rumah tangga Anda. Mungkin sudah dihapus; muat ulang halaman.";
    case "baris_tidak_valid":
      return "Ada baris impor yang tidak valid (jumlah, tanggal, atau catatan di luar aturan).";
    case "terlalu_banyak_baris":
      return "Terlalu banyak baris sekaligus (maksimal 200 per impor).";
    case "batas_sumber":
      return "Jumlah sumber email sudah mencapai batas maksimal (20).";
    case "batas_aturan":
      return "Jumlah aturan kata kunci sudah mencapai batas maksimal (100).";
    case "batas_kotak_masuk":
      return "Kotak masuk sudah penuh (maksimal 300). Kategorikan atau buang sebagian dulu.";
  }
  // Aturan data kotak masuk, sumber email, dan aturan kata kunci (migrasi 14).
  if (error.message?.includes("sumber_email_alamat_unik")) {
    return "Alamat pengirim itu sudah terdaftar sebagai sumber.";
  }
  if (error.message?.includes("aturan_kata_kunci_unik")) {
    return "Kata kunci itu sudah punya aturan.";
  }
  if (
    error.message?.includes("sumber_email_nama_aman") ||
    error.message?.includes("sumber_email_alamat_valid") ||
    error.message?.includes("aturan_kata_kunci_valid")
  ) {
    return "Isian tidak valid. Periksa panjang dan karakter yang dipakai.";
  }
  if (error.message?.includes("transaksi_masuk_tanggal_wajar")) {
    return "Tanggal tidak boleh di masa depan (menurut waktu Jakarta) dan tidak boleh sebelum tahun 2000.";
  }
  if (error.message?.includes("transaksi_masuk_jumlah_wajar")) {
    return "Jumlah harus lebih dari Rp0 dan paling besar Rp1.000.000.000.";
  }
  if (error.message?.includes("transaksi_masuk_catatan_aman")) {
    return "Catatan maksimal 100 karakter, tanpa baris baru atau karakter tak terlihat.";
  }
  if (error.message?.includes("aturan_kantong_sama_rumah_tangga")) {
    return "Kantong tidak ditemukan di rumah tangga Anda. Mungkin sudah dihapus; muat ulang halaman.";
  }
  // Aturan data transaksi (migrasi 7). Pesan database menyebut nama aturannya.
  if (error.message?.includes("transaksi_tanggal_wajar")) {
    return "Tanggal tidak boleh di masa depan (menurut waktu Jakarta) dan tidak boleh sebelum tahun 2000.";
  }
  if (error.message?.includes("transaksi_jumlah_wajar")) {
    return "Jumlah harus lebih dari Rp0 dan paling besar Rp1.000.000.000.";
  }
  if (error.message?.includes("transaksi_catatan_aman")) {
    return "Catatan maksimal 100 karakter, tanpa baris baru atau karakter tak terlihat.";
  }
  if (error.message?.includes("transaksi_kantong_sama_rumah_tangga")) {
    return "Kantong tidak ditemukan di rumah tangga Anda. Mungkin sudah dihapus; muat ulang halaman.";
  }
  // Gembok terakhir di database (migrasi 6): kalau entah bagaimana ada dua
  // keanggotaan untuk satu akun, galatnya menyebut nama aturan ini.
  if (error.message?.includes("anggota_satu_rumah_tangga")) {
    return terjemahkanGalatDb({ message: "sudah_punya_rumah_tangga" });
  }
  switch (error.code) {
    case "23505": // nama kembar
      return "Sudah ada kantong dengan nama itu.";
    case "23514": // melanggar aturan data (check)
      return "Data tidak valid. Nama 1 sampai 60 karakter (tanpa karakter tak terlihat), limit Rp0 sampai Rp1.000.000.000.000.";
    case "23503": // menunjuk baris yang tidak ada (mis. kantong sudah dihapus)
      return "Kantong tidak ditemukan di rumah tangga Anda. Mungkin sudah dihapus; muat ulang halaman.";
    case "42501": // tidak punya izin
      return "Anda tidak punya izin untuk melakukan ini.";
    case "42P01": // tabel tidak ada
    case "PGRST200": // hubungan antartabel tidak ada (tabelnya belum dibuat)
    case "PGRST202": // fungsi tidak ada
    case "PGRST205": // tabel tidak ada di cache API
      return "Database belum siap. Jalankan dulu file SQL di folder supabase/migrations (lihat README).";
  }
  return PESAN_UMUM;
}
