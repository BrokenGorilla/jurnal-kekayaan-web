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

// Alasan sebuah ketikan jumlah Rupiah ditolak.
export type AlasanRupiahDitolak =
  | "kosong" // tidak diisi
  | "negatif" // diawali tanda minus
  | "pecahan" // koma, atau titik yang bukan pemisah ribuan ("25.5", "12,50")
  | "bukan_angka" // ada huruf atau karakter lain
  | "terlalu_besar"; // lebih dari batas wajar

export type HasilRupiah = { angka: number } | { alasan: AlasanRupiahDitolak };

// Memeriksa ketikan pengguna dan memberi tahu KENAPA ditolak (kalau ditolak).
//
// Aturan (sengaja ketat, supaya angka tidak pernah diam-diam berubah):
//  - Hanya bilangan bulat Rupiah. Boleh diawali "Rp" (huruf besar/kecil) dan
//    spasi, mis. "Rp 1.500.000".
//  - Titik HANYA dibaca sebagai pemisah ribuan bila membentuk kelompok
//    tepat 3 angka: "1.500.000" -> 1500000 (pola ^\d{1,3}(\.\d{3})+$).
//    Kelompok pertama tidak boleh berawalan 0 ("0.500" ditolak: itu lebih
//    mirip pecahan 0,5 daripada 500).
//  - Selain bentuk itu, hanya angka polos: "1500000".
//  - Semua yang lain DITOLAK, bukan ditebak: "25.5", "25.50", "1.50",
//    "12,50" (tebakan "25.5 = Rp255" akan merusak catatan keuangan).
export function periksaRupiah(teks: string): HasilRupiah {
  const t = teks.trim().replace(/^rp\s*/i, "");

  if (t === "") return { alasan: "kosong" };
  if (t.startsWith("-")) return { alasan: "negatif" };
  if (t.includes(",")) return { alasan: "pecahan" };

  let digit: string;
  if (/^\d+$/.test(t)) {
    digit = t; // angka polos
  } else if (/^[1-9]\d{0,2}(\.\d{3})+$/.test(t)) {
    digit = t.replace(/\./g, ""); // titik ribuan yang sah
  } else if (/^[\d.]+$/.test(t)) {
    return { alasan: "pecahan" }; // angka dengan titik yang bukan ribuan
  } else {
    return { alasan: "bukan_angka" };
  }

  if (digit.length > 13) return { alasan: "terlalu_besar" };
  const angka = Number(digit);
  if (angka > MAKS_LIMIT) return { alasan: "terlalu_besar" };
  return { angka };
}

// Membaca ketikan pengguna menjadi angka Rupiah (null bila ditolak).
// Lihat periksaRupiah untuk aturan lengkap dan alasan penolakan.
export function bacaRupiah(teks: string): number | null {
  const hasil = periksaRupiah(teks);
  return "angka" in hasil ? hasil.angka : null;
}

// Kalimat galat bahasa Indonesia untuk ketikan yang ditolak.
// `nama` = nama isian di layar, mis. "Jumlah" atau "Limit bulanan".
export function pesanGalatRupiah(
  alasan: AlasanRupiahDitolak,
  nama: string,
): string {
  switch (alasan) {
    case "kosong":
      return `${nama} belum diisi.`;
    case "negatif":
      return `${nama} tidak boleh negatif. Tulis angka tanpa tanda minus, contoh: 25000.`;
    case "pecahan":
      return `${nama} harus bilangan bulat Rupiah, tanpa pecahan. Koma dan titik desimal tidak diterima ("25.5" atau "12,50" ditolak). Titik hanya boleh sebagai pemisah ribuan dengan tepat 3 angka sesudahnya, contoh: 25000 atau 25.000.`;
    case "terlalu_besar":
      return `${nama} terlalu besar.`;
    case "bukan_angka":
      return `${nama} harus angka bulat Rupiah, contoh: 25000 (tanpa huruf atau simbol).`;
  }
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

// Jam saja dalam zona waktu Jakarta, mis. "19.42". Dipakai untuk "dicatat
// pukul ..." (jam saat transaksi DICATAT, bukan jam belanjanya).
export function formatJam(iso: string): string {
  return new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "Asia/Jakarta",
  }).format(new Date(iso));
}
