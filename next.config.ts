import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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
