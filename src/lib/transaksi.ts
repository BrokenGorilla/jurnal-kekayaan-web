// Aturan isian transaksi yang dipakai BERSAMA oleh "tambah" dan "ubah"
// (src/app/transaksi/actions.ts) dan oleh lembar transaksi. Fungsinya murni
// (tidak membaca database), jadi bisa diuji (src/lib/transaksi.test.ts).
//
// Teks pesan galat di sini dipindahkan apa adanya dari actions.ts; tidak ada
// pesan yang berubah.

import { formatRupiah, pesanGalatRupiah, periksaRupiah } from "@/lib/format";
import { adalahUuid } from "@/lib/aksi";
import {
  catatanValid,
  MAKS_CATATAN,
  MAKS_JUMLAH_TRANSAKSI,
  TANGGAL_PALING_AWAL,
} from "@/lib/konstanta";
import { tanggalNyata } from "@/lib/waktu";

// Hasil memeriksa satu isian: nilai yang sah, atau pesan galat.
export type Periksa<T> = { nilai: T } | { galat: string };

export function periksaKantong(teks: string): Periksa<string> {
  if (!adalahUuid(teks)) return { galat: "Pilih kantong terlebih dahulu." };
  return { nilai: teks };
}

const PESAN_JUMLAH_BESAR = `Jumlah terlalu besar. Paling besar ${formatRupiah(MAKS_JUMLAH_TRANSAKSI)} per transaksi.`;

export function periksaJumlah(teks: string): Periksa<number> {
  const hasil = periksaRupiah(teks.trim());
  if ("alasan" in hasil) {
    // Angka raksasa: pakai pesan yang menyebut batas per transaksi.
    return {
      galat:
        hasil.alasan === "terlalu_besar"
          ? PESAN_JUMLAH_BESAR
          : pesanGalatRupiah(hasil.alasan, "Jumlah"),
    };
  }
  if (hasil.angka <= 0) return { galat: "Jumlah harus lebih dari Rp0." };
  if (hasil.angka > MAKS_JUMLAH_TRANSAKSI) return { galat: PESAN_JUMLAH_BESAR };
  return { nilai: hasil.angka };
}

// Catatan kosong disimpan sebagai null.
export function periksaCatatan(teks: string): Periksa<string | null> {
  const catatan = teks.trim();
  if (!catatanValid(catatan)) {
    return {
      galat: `Catatan maksimal ${MAKS_CATATAN} karakter, tanpa baris baru atau karakter tak terlihat.`,
    };
  }
  return { nilai: catatan === "" ? null : catatan };
}

// Penanda pribadi pada PATCH berbentuk teks "true" atau "false" (selain itu
// ditolak). Siapa yang boleh mengubahnya dijaga database (hanya pencatat).
export function periksaPribadi(teks: string): Periksa<boolean> {
  if (teks === "true") return { nilai: true };
  if (teks === "false") return { nilai: false };
  return { galat: "Pilihan pribadi tidak dikenali. Muat ulang halaman." };
}

// Kotak centang formulir "tambah": browser mengirim "on" bila dicentang, dan
// tidak mengirim apa pun bila tidak.
export function bacaCentang(teks: string): boolean {
  return teks === "on";
}

// `hariIni` = tanggal hari ini menurut WIB (hariIniWib()).
export function periksaTanggal(teks: string, hariIni: string): Periksa<string> {
  const tanggal = teks.trim();
  if (!tanggalNyata(tanggal)) {
    return { galat: "Tanggal tidak valid. Pilih tanggal dari kalender." };
  }
  if (tanggal < TANGGAL_PALING_AWAL) {
    return { galat: "Tanggal tidak boleh sebelum tahun 2000." };
  }
  if (tanggal > hariIni) {
    return { galat: "Tanggal tidak boleh di masa depan (menurut waktu Jakarta)." };
  }
  return { nilai: tanggal };
}

// ---------------------------------------------------------------------
// Ubah sebagian (PATCH): hanya kolom yang dikirim yang diperiksa/diubah.
// ---------------------------------------------------------------------

export type KolomTransaksi =
  | "kantong_id"
  | "jumlah"
  | "catatan"
  | "tanggal"
  | "pribadi";

// Kolom yang akan diubah di database (hanya yang benar-benar dikirim).
export type PerubahanTransaksi = {
  kantong_id?: string;
  jumlah?: number;
  catatan?: string | null;
  tanggal?: string;
  pribadi?: boolean;
};

// `isian` = nilai isian yang DIKIRIM (kolom yang tidak ada di sini berarti
// "jangan diubah"). Mengembalikan kolom siap simpan, atau pesan galat.
export function susunPerubahan(
  isian: Partial<Record<KolomTransaksi, string>>,
  hariIni: string,
): { galat: string } | { perubahan: PerubahanTransaksi } {
  const perubahan: PerubahanTransaksi = {};
  if (isian.kantong_id !== undefined) {
    const h = periksaKantong(isian.kantong_id);
    if ("galat" in h) return { galat: h.galat };
    perubahan.kantong_id = h.nilai;
  }
  if (isian.jumlah !== undefined) {
    const h = periksaJumlah(isian.jumlah);
    if ("galat" in h) return { galat: h.galat };
    perubahan.jumlah = h.nilai;
  }
  if (isian.catatan !== undefined) {
    const h = periksaCatatan(isian.catatan);
    if ("galat" in h) return { galat: h.galat };
    perubahan.catatan = h.nilai;
  }
  if (isian.tanggal !== undefined) {
    const h = periksaTanggal(isian.tanggal, hariIni);
    if ("galat" in h) return { galat: h.galat };
    perubahan.tanggal = h.nilai;
  }
  if (isian.pribadi !== undefined) {
    const h = periksaPribadi(isian.pribadi);
    if ("galat" in h) return { galat: h.galat };
    perubahan.pribadi = h.nilai;
  }
  if (Object.keys(perubahan).length === 0) {
    return { galat: "Tidak ada yang diubah." };
  }
  return { perubahan };
}

// ---------------------------------------------------------------------
// Lembar transaksi: bandingkan dengan nilai SAAT LEMBAR DIBUKA
// ---------------------------------------------------------------------

export type NilaiTransaksi = {
  kantong_id: string;
  jumlah: number;
  catatan: string | null;
  tanggal: string;
  pribadi: boolean;
};

// Dari nilai asal (saat lembar dibuka) dan nilai yang diinginkan pengguna,
// ambil HANYA kolom yang berbeda, dalam bentuk isian teks siap kirim.
// Kolom yang tidak diubah pengguna tidak ikut dikirim, sehingga perubahan
// orang lain pada kolom itu (saat lembar terbuka) tidak tertimpa.
export function kolomYangBerubah(
  asal: NilaiTransaksi,
  baru: {
    kantong_id: string;
    jumlah: string;
    catatan: string;
    tanggal: string;
    pribadi?: boolean;
  },
): Partial<Record<KolomTransaksi, string>> {
  const hasil: Partial<Record<KolomTransaksi, string>> = {};
  if (baru.kantong_id !== asal.kantong_id) hasil.kantong_id = baru.kantong_id;
  if (baru.jumlah.trim() !== String(asal.jumlah)) hasil.jumlah = baru.jumlah;
  if (baru.catatan.trim() !== (asal.catatan ?? "")) hasil.catatan = baru.catatan;
  if (baru.tanggal !== asal.tanggal) hasil.tanggal = baru.tanggal;
  if (baru.pribadi !== undefined && baru.pribadi !== asal.pribadi) {
    hasil.pribadi = String(baru.pribadi);
  }
  return hasil;
}
