// Isian formulir "Catat pengeluaran" di Beranda. (Baris transaksi yang bisa
// diketuk, beserta lembar ubah/pindah/hapus, ada di DaftarTransaksi.tsx.)
//
// Semua anggota rumah tangga boleh mengubah dan menghapus transaksi (bukan
// hanya pencatatnya). Itu keputusan produk; database mengizinkannya.

import type { FieldForm } from "@/components/FormAksi";
import { MAKS_CATATAN, TANGGAL_PALING_AWAL } from "@/lib/konstanta";
import { PETUNJUK_PRIBADI } from "@/lib/pribadi";

export type DataTransaksi = {
  id: string;
  kantong_id: string;
  jumlah: number;
  catatan: string | null;
  tanggal: string;
  // Nama yang ditampilkan: "budi (Anda)", "Mantan anggota", dst.
  pencatat: string;
};

export type PilihanKantong = { id: string; nama: string };

export function isianTransaksi(
  kantong: PilihanKantong[],
  hariIni: string,
  t?: DataTransaksi,
): FieldForm[] {
  return [
    {
      name: "kantong_id",
      label: "Kantong",
      tipe: "pilihan",
      opsi: [
        ...(t ? [] : [{ nilai: "", label: "Pilih kantong..." }]),
        ...kantong.map((k) => ({ nilai: k.id, label: k.nama })),
      ],
      defaultValue: t?.kantong_id,
    },
    {
      name: "jumlah",
      label: "Jumlah (Rupiah)",
      tipe: "angka",
      placeholder: "Contoh: 25000",
      petunjuk: "Angka bulat saja, tanpa koma.",
      maxLength: 16,
      defaultValue: t ? String(t.jumlah) : undefined,
    },
    {
      name: "catatan",
      label: "Catatan (boleh dikosongkan)",
      placeholder: "Contoh: Makan siang",
      maxLength: MAKS_CATATAN,
      wajib: false,
      defaultValue: t?.catatan ?? undefined,
    },
    {
      name: "tanggal",
      label: "Tanggal",
      tipe: "tanggal",
      tanggalMin: TANGGAL_PALING_AWAL,
      tanggalMaks: hariIni,
      defaultValue: t?.tanggal ?? hariIni,
    },
    // Hanya saat MENAMBAH. Mengubah penanda transaksi yang sudah ada
    // dilakukan dari lembar transaksi, dan hanya oleh pencatatnya.
    ...(t
      ? []
      : [
          {
            name: "pribadi",
            label: "Catat sebagai pribadi",
            tipe: "centang" as const,
            petunjuk: PETUNJUK_PRIBADI,
          },
        ]),
  ];
}
