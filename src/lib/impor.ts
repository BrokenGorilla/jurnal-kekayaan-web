// Fungsi MURNI untuk impor transaksi (kotak masuk, aturan kata kunci, sumber
// email). Tidak membaca database dan tidak memanggil jaringan, jadi gampang
// diuji (src/lib/impor.test.ts). Aturan angka dan teks di sini HARUS sama
// dengan aturan di database (supabase/migrations/20261222000014_fondasi_impor.sql);
// database-lah yang benar-benar menegakkannya, kode ini hanya agar galat
// terdeteksi lebih awal dan pesannya ramah.
//
// Dipakai oleh layar kotak masuk sekarang, dan oleh impor Google nanti (4b).

import { catatanValid } from "@/lib/konstanta";
import type { Periksa } from "@/lib/transaksi";

// Batas per rumah tangga (dijaga trigger di database).
export const MAKS_SUMBER = 20;
export const MAKS_ATURAN = 100;
export const MAKS_KOTAK_MASUK = 300;
// Satu panggilan impor_transaksi paling banyak 200 baris.
export const MAKS_BARIS_IMPOR = 200;

export const MIN_KATA_KUNCI = 2;
export const MAKS_KATA_KUNCI = 40;
export const MAKS_NAMA_SUMBER = 40;
export const MAKS_ALAMAT_SUMBER = 120;

const panjang = (teks: string) => Array.from(teks).length;

// Huruf kecil, spasi beruntun jadi satu, tepi dipangkas. Dipakai untuk
// membandingkan catatan dengan kata kunci.
export function normalisasiTeks(teks: string): string {
  return teks.toLowerCase().replace(/\s+/g, " ").trim();
}

// Kata kunci: huruf, angka, spasi, dan . & ' / _ - saja. Disimpan huruf kecil.
const POLA_KATA_KUNCI = /^[\p{L}\p{N} .&'/_-]+$/u;

export function periksaKataKunci(teks: string): Periksa<string> {
  const kata = normalisasiTeks(teks);
  const n = panjang(kata);
  if (n < MIN_KATA_KUNCI || n > MAKS_KATA_KUNCI) {
    return {
      galat: `Kata kunci harus ${MIN_KATA_KUNCI} sampai ${MAKS_KATA_KUNCI} karakter.`,
    };
  }
  if (!POLA_KATA_KUNCI.test(kata) || !catatanValid(kata)) {
    return {
      galat:
        "Kata kunci hanya boleh berisi huruf, angka, spasi, dan tanda . & ' / _ -",
    };
  }
  return { nilai: kata };
}

export function periksaNamaSumber(teks: string): Periksa<string> {
  const nama = teks.trim();
  const n = panjang(nama);
  if (n < 1 || n > MAKS_NAMA_SUMBER) {
    return { galat: `Nama sumber harus 1 sampai ${MAKS_NAMA_SUMBER} karakter.` };
  }
  if (!catatanValid(nama)) {
    return { galat: "Nama sumber tidak boleh berisi baris baru atau karakter tak terlihat." };
  }
  return { nilai: nama };
}

// Sama dengan constraint sumber_email_alamat_valid: alamat lengkap
// ("no-reply@dana.id") atau domain saja ("dana.id"), huruf kecil.
const POLA_ALAMAT = /^([a-z0-9._%+-]+@)?[a-z0-9-]+(\.[a-z0-9-]+)+$/;

export function periksaAlamatSumber(teks: string): Periksa<string> {
  const alamat = teks.trim().toLowerCase();
  if (alamat.length > MAKS_ALAMAT_SUMBER || !POLA_ALAMAT.test(alamat)) {
    return {
      galat:
        "Alamat pengirim tidak valid. Tulis alamat email lengkap (misalnya no-reply@dana.id) atau domainnya saja (dana.id).",
    };
  }
  return { nilai: alamat };
}

export type Aturan = { kata_kunci: string; kantong_id: string };

// Kantong yang cocok dengan sebuah catatan, atau null kalau tidak ada aturan
// yang cocok. Aturan cocok bila kata kuncinya MUNCUL di catatan (huruf besar
// kecil tidak berpengaruh). Kalau beberapa aturan cocok, kata kunci yang
// PALING PANJANG menang (lebih spesifik); kalau sama panjang, yang lebih dulu
// di daftar.
export function cocokkanKantong(
  catatan: string | null | undefined,
  aturan: Aturan[],
): string | null {
  if (!catatan) return null;
  const teks = normalisasiTeks(catatan);
  if (teks === "") return null;
  let terbaik: Aturan | null = null;
  for (const a of aturan) {
    const kata = normalisasiTeks(a.kata_kunci);
    if (kata === "" || !teks.includes(kata)) continue;
    if (!terbaik || kata.length > normalisasiTeks(terbaik.kata_kunci).length) {
      terbaik = a;
    }
  }
  return terbaik ? terbaik.kantong_id : null;
}

// Usulan kata kunci dari sebuah catatan (untuk mengisi kotak "ingat kata
// kunci"): catatannya sendiri bila sah, kalau tidak, kosong.
export function sarankanKataKunci(catatan: string | null | undefined): string {
  if (!catatan) return "";
  const hasil = periksaKataKunci(catatan);
  return "nilai" in hasil ? hasil.nilai : "";
}

// Angka pada lencana: "99+" bila lebih dari 99.
export function teksLencana(jumlah: number): string {
  return jumlah > 99 ? "99+" : String(jumlah);
}

// ---------------------------------------------------------------------
// Satu baris impor, seperti yang diterima impor_transaksi() di database.
// ---------------------------------------------------------------------
export type BarisImpor = {
  kunci: string;
  tanggal: string; // 2026-12-22
  jumlah: number;
  catatan: string | null;
  sumber: string | null;
  kantong_id: string | null;
};

// Tanggal "2026-12-22" mundur `hari` hari (UTC murni, tanpa pengaruh zona).
function mundur(tanggal: string, hari: number): string {
  const [t, b, h] = tanggal.split("-").map(Number);
  const d = new Date(Date.UTC(t, b - 1, h - hari));
  const dua = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${dua(d.getUTCMonth() + 1)}-${dua(d.getUTCDate())}`;
}

// Empat transaksi KARANGAN untuk mencoba kotak masuk tanpa email sungguhan
// (mode simulasi). Merek fiktif. Sidik jarinya memuat tanggal hari ini, jadi
// menekan tombolnya dua kali pada hari yang sama tidak menggandakan baris.
export function buatContohKotakMasuk(hariIni: string): BarisImpor[] {
  const dasar = (n: number) => `contoh-${hariIni}-${n}`;
  return [
    { kunci: dasar(1), tanggal: hariIni, jumlah: 23500, catatan: "Warung Bu Sari", sumber: "DANA", kantong_id: null },
    { kunci: dasar(2), tanggal: hariIni, jumlah: 87000, catatan: "Toko Sinar Jaya", sumber: "OVO", kantong_id: null },
    { kunci: dasar(3), tanggal: mundur(hariIni, 1), jumlah: 38500, catatan: "Kedai Kopi Senandika", sumber: "Jago", kantong_id: null },
    { kunci: dasar(4), tanggal: mundur(hariIni, 2), jumlah: 150000, catatan: "Token listrik", sumber: "DANA", kantong_id: null },
  ];
}
