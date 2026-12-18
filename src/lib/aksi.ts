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
      return "Nama harus 1 sampai 60 karakter.";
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
    case "sudah_ada_kantong":
      return "Rumah tangga ini sudah punya kantong. Contoh hanya bisa dipakai saat belum ada kantong.";
  }
  switch (error.code) {
    case "23505": // nama kembar
      return "Sudah ada kantong dengan nama itu.";
    case "23514": // melanggar aturan data (check)
      return "Data tidak valid. Nama 1 sampai 60 karakter, limit Rp0 sampai Rp1.000.000.000.000.";
    case "42501": // tidak punya izin
      return "Anda tidak punya izin untuk melakukan ini.";
    case "42P01": // tabel tidak ada
    case "PGRST202": // fungsi tidak ada
    case "PGRST205": // tabel tidak ada di cache API
      return "Database belum siap. Jalankan dulu file SQL di folder supabase/migrations (lihat README).";
  }
  return PESAN_UMUM;
}
