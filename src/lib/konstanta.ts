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
