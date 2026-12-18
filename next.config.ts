import type { NextConfig } from "next";

// Header keamanan untuk semua halaman. Sengaja TIDAK memakai Content-Security-Policy
// penuh (script-src), karena Next.js menyisipkan skrip kecil di halaman dan
// aturan yang terlalu ketat bisa merusak aplikasi. Yang dipasang hanya aturan
// yang aman dan jelas manfaatnya:
const headerKeamanan = [
  // Halaman ini tidak boleh dimuat di dalam <iframe> situs lain (anti "clickjacking").
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  { key: "X-Frame-Options", value: "DENY" }, // sama, untuk browser lama
  // Browser tidak boleh menebak jenis file.
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Alamat lengkap halaman tidak dikirim ke situs lain saat pengguna klik tautan keluar.
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Aplikasi ini tidak butuh kamera/mikrofon/lokasi.
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
];

const nextConfig: NextConfig = {
  async headers() {
    return [{ source: "/:path*", headers: headerKeamanan }];
  },
  // Pengaturan tambahan Next.js ditaruh di sini (sengaja kosong untuk Tahap 1).
  //
  // Catatan: template bawaan mengaktifkan fitur lanjutan "cacheComponents".
  // Fitur itu mewajibkan pola kode yang lebih rumit untuk halaman login,
  // jadi untuk tahap pemula ini kita matikan agar kodenya mudah dipahami.
  turbopack: {
    // Aturan bawaan template agar Tailwind CSS bekerja dengan Turbopack.
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
