"use server";

// Membaca total pemakaian tiap kantong untuk SATU bulan (dipakai kotak
// "Masuk ke" di lembar transaksi bila bulannya belum ada di data halaman).
// Hanya membaca, lewat fungsi database laporan_harian (migrasi 9) yang
// memeriksa keanggotaan dan tunduk pada RLS. Mengubah data tidak mungkin
// lewat sini.

import { adalahUuid, terjemahkanGalatDb } from "@/lib/aksi";
import { akhirBulan, awalBulan } from "@/lib/laporan";
import { wajibLogin } from "@/lib/rumah-tangga";
import { tanggalNyata } from "@/lib/waktu";

export type HasilPemakaianBulan = {
  // id kantong -> total terpakai bulan itu
  data?: Record<string, number>;
  galat?: string;
};

export async function bacaPemakaianBulan(
  rumahTanggaId: string,
  tanggal: string,
): Promise<HasilPemakaianBulan> {
  if (!adalahUuid(rumahTanggaId) || !tanggalNyata(tanggal)) {
    return { galat: "Rumah tangga tidak dikenali. Muat ulang halaman." };
  }
  const { supabase } = await wajibLogin();
  const { data, error } = await supabase.rpc("laporan_harian", {
    p_rumah_tangga_id: rumahTanggaId,
    p_dari: awalBulan(tanggal),
    p_sampai: akhirBulan(tanggal),
  });
  if (error) return { galat: terjemahkanGalatDb(error) };

  const hasil: Record<string, number> = {};
  for (const b of (data ?? []) as { kantong_id: string; jumlah: number }[]) {
    hasil[b.kantong_id] = (hasil[b.kantong_id] ?? 0) + Number(b.jumlah);
  }
  return { data: hasil };
}
