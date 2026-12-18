import { MAKS_LIMIT } from "@/lib/konstanta";

// Mengubah angka menjadi tulisan Rupiah: 1500000 -> "Rp1.500.000".
// Sengaja ditulis manual (tanpa Intl) supaya hasilnya selalu sama di
// komputer, server, maupun Vercel.
export function formatRupiah(angka: number): string {
  const bulat = Math.round(angka);
  const tanda = bulat < 0 ? "-" : "";
  const digit = String(Math.abs(bulat)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${tanda}Rp${digit}`;
}

// Membaca ketikan pengguna menjadi angka Rupiah.
// Boleh diketik "1500000", "1.500.000", atau "Rp 1.500.000".
// Mengembalikan null kalau bukan bilangan bulat 0 .. 1 triliun
// (misalnya ada huruf, koma desimal, atau tanda minus).
export function bacaRupiah(teks: string): number | null {
  const bersih = teks.replace(/rp/gi, "").replace(/[\s.]/g, "");
  if (!/^\d{1,13}$/.test(bersih)) return null;
  const angka = Number(bersih);
  return angka <= MAKS_LIMIT ? angka : null;
}

// Memecah kode 16 karakter jadi 4 kelompok agar mudah dibaca/disalin:
// "0123456789ABCDEF" -> "0123-4567-89AB-CDEF".
export function formatKode(kode: string): string {
  return kode.match(/.{1,4}/g)?.join("-") ?? kode;
}

// Tanggal kalender "2026-12-19" -> "19 Des 2026". Tanggal ini TIDAK punya
// jam, jadi dibaca sebagai UTC lalu ditampilkan sebagai UTC: hasilnya tidak
// akan pernah bergeser sehari karena zona waktu.
export function formatTanggal(tanggal: string): string {
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${tanggal}T00:00:00Z`));
}

// Seperti formatTanggal, dengan nama hari: "Sabtu, 19 Des 2026".
export function formatTanggalHari(tanggal: string): string {
  return new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${tanggal}T00:00:00Z`));
}

// Nama bulan dan tahun: "2026-12-01" -> "Desember 2026".
export function formatBulan(tanggal: string): string {
  return new Intl.DateTimeFormat("id-ID", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${tanggal}T00:00:00Z`));
}

// Tanggal-jam dalam zona waktu Jakarta, mis. "25 Des 2026, 14.30".
export function formatTanggalJam(iso: string): string {
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(new Date(iso));
}
