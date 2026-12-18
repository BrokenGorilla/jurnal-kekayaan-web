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
export const MAKS_RUMAH_TANGGA_PEMBUAT = 5;
export const MAKS_KODE_AKTIF = 5;

// Karakter "tak terlihat" yang ditolak di nama: karakter kontrol, penyusun
// arah tulisan (bisa dipakai menipu tampilan), dan spasi lebar nol.
// HARUS sama dengan aturan `nama_aman` di database (migrasi 4).
const POLA_KARAKTER_TERLARANG =
  /[\u0001-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/;

// Apakah nama ini panjangnya wajar (1..60) dan bebas karakter terlarang?
export function namaValid(nama: string): boolean {
  return (
    nama.length >= 1 &&
    nama.length <= MAKS_NAMA &&
    !POLA_KARAKTER_TERLARANG.test(nama)
  );
}
