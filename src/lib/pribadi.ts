// Teks dan aturan kecil untuk TRANSAKSI PRIBADI (migrasi 11, Tahap 4b).
// Dipisah dari tampilan supaya kalimatnya sama di semua layar dan bisa diuji.
//
// Aturannya (dijaga database, bukan hanya layar):
//   * Hanya pencatat yang melihat catatan, kantong asal, dan namanya.
//   * Anggota lain hanya melihat ANGKANYA: tanggal dan jumlah per hari, ikut
//     terhitung ke TOTAL pengeluaran rumah tangga. Angka itu tidak masuk ke
//     kantong mana pun, sehingga angka per kantong bisa berbeda antar anggota.

// Catatan kecil di layar yang menampilkan angka per kantong (Beranda,
// Kantong, Laporan bulan).
export const CATATAN_ANGKA_KANTONG =
  "Angka per kantong hanya menghitung transaksi yang bisa Anda lihat. Pengeluaran pribadi anggota lain ikut ke total saja, tidak ke kantong mana pun, jadi angka per kantong bisa berbeda antar anggota.";

// Pemberitahuan jujur di formulir catat dan di lembar transaksi.
export const PETUNJUK_PRIBADI =
  "Hanya Anda yang melihat catatan, kantong, dan nama pencatatnya. Anggota lain tetap melihat tanggal dan jumlahnya ikut menambah total pengeluaran rumah tangga.";

// Peringatan saat transaksi bersama dijadikan pribadi (atau sebaliknya):
// perpindahan angkanya terlihat anggota lain.
export const PERINGATAN_UBAH_PRIBADI =
  "Anggota lain akan melihat transaksi ini hilang dari daftar mereka, dan jumlahnya pindah menjadi angka pribadi (tanpa rincian).";

export const PERINGATAN_HAPUS_KANTONG =
  "Transaksi pribadi anggota lain di kantong ini juga ikut terhapus, dan tidak ditampilkan di sini.";

// "Termasuk Rp... pengeluaran pribadi anggota lain" (rincian tidak ada).
export function teksPribadiLain(jumlahRupiah: string): string {
  return `Termasuk ${jumlahRupiah} pengeluaran pribadi anggota lain (tanpa rincian)`;
}

// Label singkat di daftar transaksi.
export const LABEL_PRIBADI = "Pribadi";
