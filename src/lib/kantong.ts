// Ubah sebagian (PATCH) untuk kantong: hanya kolom yang dikirim yang
// diperiksa dan diubah. Sama dengan cara ubahTransaksi (src/lib/transaksi.ts),
// supaya perubahan orang lain pada kolom lain tidak tertimpa.
//
// Aturan nama dan limit sama dengan formulir "Kelola kantong" (nama 1 sampai
// 60 karakter tanpa karakter tak terlihat; limit Rupiah bulat).

import { pesanGalatRupiah, periksaRupiah } from "@/lib/format";
import { MAKS_NAMA, namaValid } from "@/lib/konstanta";
import { adalahKunciIkon } from "@/lib/tampilan";

export type KolomKantong = "nama" | "limit_bulanan" | "variabel" | "ikon";

export type PerubahanKantong = {
  nama?: string;
  limit_bulanan?: number;
  variabel?: boolean;
  // null = kembali ke otomatis (dari nama).
  ikon?: string | null;
};

// `isian` = nilai yang DIKIRIM (kolom yang tidak ada berarti "jangan ubah").
// `variabel` dikirim sebagai "ya" atau "tidak" (kotak centang yang tidak
// dicentang tidak terkirim sama sekali, jadi tidak bisa dibedakan dari
// "tidak diubah" kalau dikirim seperti biasa).
export function susunPerubahanKantong(
  isian: Partial<Record<KolomKantong, string>>,
): { galat: string } | { perubahan: PerubahanKantong } {
  const perubahan: PerubahanKantong = {};

  if (isian.nama !== undefined) {
    const nama = isian.nama.trim();
    if (!namaValid(nama)) {
      return {
        galat: `Nama kantong harus 1 sampai ${MAKS_NAMA} karakter dan tanpa karakter tak terlihat.`,
      };
    }
    perubahan.nama = nama;
  }
  if (isian.limit_bulanan !== undefined) {
    const h = periksaRupiah(isian.limit_bulanan.trim());
    if ("alasan" in h) {
      return { galat: pesanGalatRupiah(h.alasan, "Limit bulanan") };
    }
    perubahan.limit_bulanan = h.angka;
  }
  if (isian.variabel !== undefined) {
    if (isian.variabel !== "ya" && isian.variabel !== "tidak") {
      return { galat: "Pilihan kantong variabel tidak dikenali." };
    }
    perubahan.variabel = isian.variabel === "ya";
  }
  if (isian.ikon !== undefined) {
    // Teks kosong = "otomatis dari nama" (disimpan sebagai NULL).
    if (isian.ikon === "") {
      perubahan.ikon = null;
    } else if (adalahKunciIkon(isian.ikon)) {
      perubahan.ikon = isian.ikon;
    } else {
      return { galat: "Ikon yang dipilih tidak dikenali." };
    }
  }

  if (Object.keys(perubahan).length === 0) {
    return { galat: "Tidak ada yang diubah." };
  }
  return { perubahan };
}

export type NilaiKantong = {
  nama: string;
  // null = otomatis dari nama.
  ikon: string | null;
  limit_bulanan: number;
  variabel: boolean;
};

// Dari nilai SAAT LEMBAR DIBUKA dan nilai yang diinginkan pengguna, ambil
// HANYA kolom yang berbeda (dalam bentuk isian teks siap kirim).
export function kolomKantongBerubah(
  asal: NilaiKantong,
  // `ikon` kosong ("") = otomatis dari nama.
  baru: { nama: string; limit_bulanan: string; variabel: boolean; ikon: string },
): Partial<Record<KolomKantong, string>> {
  const hasil: Partial<Record<KolomKantong, string>> = {};
  if (baru.nama.trim() !== asal.nama) hasil.nama = baru.nama;
  if (baru.limit_bulanan.trim() !== String(asal.limit_bulanan)) {
    hasil.limit_bulanan = baru.limit_bulanan;
  }
  if (baru.variabel !== asal.variabel) hasil.variabel = baru.variabel ? "ya" : "tidak";
  if (baru.ikon !== (asal.ikon ?? "")) hasil.ikon = baru.ikon;
  return hasil;
}
