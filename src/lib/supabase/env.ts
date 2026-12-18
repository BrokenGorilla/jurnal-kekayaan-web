// Membaca alamat dan kunci Supabase dari "environment variable"
// (pengaturan rahasia yang disimpan di luar kode: .env.local di komputer,
// atau menu Environment Variables di Vercel).
//
// Jika belum diisi, kita beri pesan error yang jelas dalam bahasa Indonesia,
// bukan error teknis yang membingungkan.

export const PESAN_ENV_KOSONG =
  "Konfigurasi Supabase belum lengkap. Isi NEXT_PUBLIC_SUPABASE_URL dan " +
  "NEXT_PUBLIC_SUPABASE_ANON_KEY (lihat file .env.example dan README.md).";

export function getSupabaseEnv() {
  // Penulisan "process.env.NAMA" harus persis begini (jangan dibuat dinamis),
  // karena Next.js mengganti nilainya saat build.
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    throw new Error(PESAN_ENV_KOSONG);
  }
  return { url, anonKey };
}
