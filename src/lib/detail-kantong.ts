// Hitungan MURNI untuk halaman detail satu kantong (tidak membaca database).
// Aturan status tetap di src/lib/anggaran.ts; file ini hanya menyusun angka
// bulan berjalan: garis "Laju", rata-rata per hari, dan jatah aman per hari.
//
// Periode yang dipakai: BULAN BERJALAN (tanggal 1 sampai hari ini, WIB).
// Hanya bulan yang punya limit pasti di semua kantong; limit harian dan
// mingguan (kantong variabel) tetap tampil di kartu "Per periode".

import type { Status } from "@/lib/anggaran";
import { hariDalamBulan, type BarisHarian } from "@/lib/laporan";
import { sisaHariBulan } from "@/lib/tampilan";

// Kata status di halaman detail (gaya v1). Tulisan "Mendekati limit" dan
// "Melebihi limit" di tempat lain tidak berubah.
export const KATA_STATUS_DETAIL: Record<Status, string> = {
  aman: "Aman",
  dekat: "Ngebut",
  lewat: "Jebol",
};

export type Laju = {
  // Jumlah hari di bulan ini, dan hari ke berapa sekarang (1..hariTotal).
  hariTotal: number;
  hariBerjalan: number;
  // Total terpakai sampai akhir hari ke-1, ke-2, ... ke-hariBerjalan.
  kumulatif: number[];
  // Batas atas sumbu tegak: paling besar antara limit dan pemakaian.
  maksY: number;
  // Pemakaian "ideal" sampai hari ini (limit dibagi rata sepanjang bulan).
  idealHariIni: number;
  // Jumlah transaksi di bulan ini.
  banyakTransaksi: number;
};

// `baris` = hasil laporan_harian SATU kantong (baris bulan lain diabaikan).
export function susunLaju(
  hariIni: string,
  limit: number,
  baris: BarisHarian[],
): Laju {
  const hariTotal = hariDalamBulan(hariIni);
  const hariBerjalan = Number(hariIni.slice(8, 10));
  const bulan = hariIni.slice(0, 7);

  const perHari = new Array<number>(hariTotal).fill(0);
  let banyakTransaksi = 0;
  for (const b of baris) {
    if (b.tanggal.slice(0, 7) !== bulan) continue;
    const hari = Number(b.tanggal.slice(8, 10));
    if (hari < 1 || hari > hariTotal) continue;
    perHari[hari - 1] += Number(b.jumlah);
    banyakTransaksi += Number(b.banyak_transaksi);
  }

  const kumulatif: number[] = [];
  let jalan = 0;
  for (let i = 0; i < hariBerjalan; i++) {
    jalan += perHari[i];
    kumulatif.push(jalan);
  }

  const akhir = kumulatif[kumulatif.length - 1] ?? 0;
  return {
    hariTotal,
    hariBerjalan,
    kumulatif,
    maksY: Math.max(limit, akhir, 1),
    idealHariIni: Math.round((limit * hariBerjalan) / hariTotal),
    banyakTransaksi,
  };
}

export type AngkaDetail = {
  // Limit dikurangi terpakai; negatif bila lewat.
  sisa: number;
  // Terpakai dibagi hari yang sudah berjalan (dibulatkan).
  rataPerHari: number;
  // Sisa dibagi sisa hari bulan ini (hari ini ikut dihitung, dibulatkan ke
  // bawah). null bila limit sudah habis atau terlewati.
  amanPerHari: number | null;
};

export function angkaDetail(
  hariIni: string,
  terpakai: number,
  limit: number,
): AngkaDetail {
  const sisa = limit - terpakai;
  const hariBerjalan = Number(hariIni.slice(8, 10));
  return {
    sisa,
    rataPerHari: Math.round(terpakai / Math.max(1, hariBerjalan)),
    amanPerHari: sisa > 0 ? Math.floor(sisa / sisaHariBulan(hariIni)) : null,
  };
}
