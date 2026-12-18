// Angka-angka aturan produk, dikumpulkan di satu tempat.

// Maksimal anggota per rumah tangga.
// HARUS sama dengan fungsi private.maks_anggota() di database
// (supabase/migrations/20261218000002_keamanan_rls.sql). Database-lah yang
// benar-benar menegakkan aturannya; angka di sini hanya untuk tampilan.
export const MAKS_ANGGOTA = 4;

// Batas panjang nama (rumah tangga dan kantong). Sama dengan aturan di database.
export const MAKS_NAMA = 60;

// Batas atas limit satu kantong (1 triliun Rupiah). Sama dengan database.
export const MAKS_LIMIT = 1_000_000_000_000;

// Batas jumlah (dijaga database, migrasi 4; angka di sini hanya untuk pesan).
export const MAKS_KANTONG = 50;
export const MAKS_KODE_AKTIF = 5;

// Transaksi (migrasi 7). Semua angka ini juga ditegakkan database; angka di
// sini hanya agar kesalahan terdeteksi lebih awal dan pesannya ramah.
// Jumlah satu transaksi: lebih dari 0 dan paling besar Rp1 miliar.
export const MAKS_JUMLAH_TRANSAKSI = 1_000_000_000;
// Panjang catatan (dihitung per karakter, bukan per byte).
export const MAKS_CATATAN = 100;
// Batas jumlah transaksi per rumah tangga (trigger di migrasi 7).
export const MAKS_TRANSAKSI = 1000;
// Berapa transaksi terbaru yang ditampilkan di Beranda.
export const JUMLAH_TRANSAKSI_TAMPIL = 20;
// Tanggal transaksi tidak boleh sebelum ini (sama dengan database).
export const TANGGAL_PALING_AWAL = "2000-01-01";

// Karakter "tak terlihat" yang ditolak di nama: karakter kontrol, penyusun
// arah tulisan (bisa dipakai menipu tampilan), dan spasi lebar nol.
// HARUS sama dengan aturan `nama_aman` di database (migrasi 4).
const POLA_KARAKTER_TERLARANG =
  /[\u0001-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/;

// Aturan catatan transaksi sedikit LEBIH KETAT dari aturan nama: selain yang
// di atas, juga menolak lima karakter yang bisa menyamar atau merusak
// tampilan satu baris catatan:
//   U+2028 pemisah baris, U+2029 pemisah paragraf (pecah jadi dua baris),
//   U+061C penanda arah Arab, U+00AD tanda hubung lunak (tak terlihat),
//   U+3164 huruf pengisi Hangul (tampak seperti spasi kosong).
// HARUS sama dengan constraint `transaksi_catatan_aman` di migrasi 7.
// (Aturan NAMA tidak berubah karena constraint nama ada di migrasi 4.)
const POLA_CATATAN_TERLARANG =
  /[\u0001-\u001F\u007F-\u009F\u00AD\u061C\u200B-\u200F\u2028\u2029\u202A-\u202E\u2060-\u2064\u2066-\u2069\u3164\uFEFF]/;

// Apakah catatan transaksi sah? (Boleh kosong; maks 100 karakter; tanpa baris
// baru, tab, dan karakter tak terlihat. Sama dengan aturan di database.)
// Array.from menghitung per karakter sungguhan (emoji = 1), seperti Postgres.
export function catatanValid(catatan: string): boolean {
  return (
    Array.from(catatan).length <= MAKS_CATATAN &&
    !POLA_CATATAN_TERLARANG.test(catatan)
  );
}

// Apakah nama ini panjangnya wajar (1..60) dan bebas karakter terlarang?
export function namaValid(nama: string): boolean {
  return (
    nama.length >= 1 &&
    nama.length <= MAKS_NAMA &&
    !POLA_KARAKTER_TERLARANG.test(nama)
  );
}
