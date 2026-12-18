// Kumpulan kelas Tailwind yang dipakai di banyak tempat, supaya tampilan
// seragam dan mudah diganti dari satu file. Warna dan bentuk berasal dari
// token di src/app/globals.css (bukan kode warna langsung).

// Kotak isian: tinggi 48px (di atas batas sentuh 44px), garis jelas.
export const kelasInput =
  "min-h-12 w-full rounded-tombol border-[1.5px] border-garis-isian bg-white " +
  "px-4 text-base text-tinta placeholder:text-teks-sekunder " +
  "focus-visible:border-teal-tengah";

// Kartu putih. Untuk kartu berwarna (kuning/coral pucat), lihat KartuKantong.
export const kelasKartu = "rounded-kartu bg-white p-4 shadow-sm shadow-teal-gelap/5";

const dasarTombol =
  "min-h-12 w-full rounded-tombol px-4 text-base font-semibold " +
  "disabled:opacity-60 transition-colors ";

export const kelasTombol = {
  // Utama: teal-gelap, teks putih.
  utama: dasarTombol + "bg-teal-gelap text-white active:bg-teal-tengah",
  // Sekunder: latar abu-mint. Dipakai DI DALAM kartu putih.
  sekunder: dasarTombol + "bg-latar text-tinta active:bg-mint",
  // Sekunder yang berdiri langsung di latar halaman (warna latar sama dengan
  // sekunder biasa, jadi dibuat putih agar tombolnya tetap terlihat).
  sekunderDiLatar:
    dasarTombol + "bg-white text-tinta shadow-sm shadow-teal-gelap/5 active:bg-mint",
  // Bahaya: coral pucat.
  bahaya: dasarTombol + "bg-coral-pucat text-teks-coral active:bg-coral/40",
};

// Tautan yang tampil seperti tombol sekunder (di dalam kartu putih).
export const kelasTautanTombol =
  "flex min-h-12 w-full items-center justify-center rounded-tombol bg-latar " +
  "px-4 text-base font-semibold text-tinta active:bg-mint";

// Sama, tetapi untuk yang berdiri langsung di latar halaman.
export const kelasTautanTombolDiLatar =
  "flex min-h-12 w-full items-center justify-center rounded-tombol bg-white " +
  "px-4 text-base font-semibold text-tinta shadow-sm shadow-teal-gelap/5 active:bg-mint";

// Kotak pesan: galat (coral pucat), peringatan (kuning pucat), berhasil (mint).
export const kelasPesan = {
  galat: "rounded-tombol bg-coral-pucat px-4 py-3 text-sm font-medium text-teks-coral",
  peringatan:
    "rounded-tombol bg-kuning-pucat px-4 py-3 text-sm font-medium text-teks-kuning",
  sukses: "rounded-tombol bg-mint px-4 py-3 text-sm font-medium text-teal-gelap",
};

// Judul bagian di dalam halaman ("Pemakaian kantong", dst).
export const kelasJudulBagian = "text-lg font-bold text-tinta";
