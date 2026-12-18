// Waktu dalam zona Jakarta (WIB, UTC+7).
//
// Server Vercel berjalan dengan jam UTC. Antara pukul 17.00 dan 24.00 UTC,
// di Jakarta sudah hari berikutnya. Karena itu "hari ini" TIDAK BOLEH diambil
// dari tanggal mentah server (new Date().toISOString().slice(0, 10)), tetapi
// harus dihitung untuk zona Asia/Jakarta, seperti di file ini.
//
// Perhitungan periode (harian/mingguan/bulanan) dilakukan di database
// (fungsi ringkasan_kantong, migrasi 8) dengan aturan zona yang sama.

const ZONA = "Asia/Jakarta";

// Tanggal hari ini di Jakarta, bentuk "2026-12-19" (tahun-bulan-tanggal).
// `sekarang` hanya bisa diganti untuk pengujian.
export function hariIniWib(sekarang: Date = new Date()): string {
  const bagian = new Intl.DateTimeFormat("en-US", {
    timeZone: ZONA,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(sekarang);
  const ambil = (jenis: string) =>
    bagian.find((b) => b.type === jenis)?.value ?? "";
  return `${ambil("year")}-${ambil("month")}-${ambil("day")}`;
}

// Apakah teks ini tanggal kalender yang nyata dalam bentuk "2026-12-19"?
// (Menolak "2026-02-30", "2026-13-01", "abc", dan teks yang kosong.)
export function tanggalNyata(teks: string): boolean {
  const cocok = /^(\d{4})-(\d{2})-(\d{2})$/.exec(teks);
  if (!cocok) return false;
  const [tahun, bulan, tanggal] = [
    Number(cocok[1]),
    Number(cocok[2]),
    Number(cocok[3]),
  ];
  const d = new Date(Date.UTC(tahun, bulan - 1, tanggal));
  return (
    d.getUTCFullYear() === tahun &&
    d.getUTCMonth() === bulan - 1 &&
    d.getUTCDate() === tanggal
  );
}
