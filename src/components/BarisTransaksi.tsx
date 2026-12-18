// Satu baris transaksi di daftar "Transaksi terbaru": jumlah, kantong,
// tanggal, catatan, pencatat, serta bagian ubah dan hapus (bisa dibuka).
//
// Semua anggota rumah tangga boleh mengubah dan menghapus transaksi (bukan
// hanya pencatatnya). Itu keputusan produk; database mengizinkannya.

import { hapusTransaksi, ubahTransaksi } from "@/app/transaksi/actions";
import FormAksi, { type FieldForm } from "@/components/FormAksi";
import { formatRupiah, formatTanggal } from "@/lib/format";
import { MAKS_CATATAN, TANGGAL_PALING_AWAL } from "@/lib/konstanta";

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
  ];
}

export default function BarisTransaksi({
  transaksi: t,
  namaKantong,
  kantong,
  hariIni,
  rumahTanggaId,
}: {
  transaksi: DataTransaksi;
  namaKantong: string;
  kantong: PilihanKantong[];
  hariIni: string;
  rumahTanggaId: string;
}) {
  // Huruf pertama nama kantong, dipakai sebagai isi ikon kotak.
  const inisial = Array.from(namaKantong)[0]?.toUpperCase() ?? "?";

  return (
    <li className="p-4">
      <div className="flex items-start gap-3">
        {/* Ikon kotak 40px, radius 14px, latar mint. Hiasan saja (aria-hidden). */}
        <span
          aria-hidden="true"
          className="grid h-10 w-10 shrink-0 place-items-center rounded-ikon bg-mint text-base font-extrabold text-teal-gelap"
        >
          {inisial}
        </span>
        <div className="min-w-0 flex-1">
          <p className="break-words font-bold text-tinta">{namaKantong}</p>
          {t.catatan && (
            <p className="break-words text-sm text-tinta">{t.catatan}</p>
          )}
          <p className="mt-0.5 break-words text-xs text-teks-sekunder">
            {formatTanggal(t.tanggal)} · dicatat oleh {t.pencatat}
          </p>
        </div>
        <p className="shrink-0 text-right font-bold text-tinta">
          {formatRupiah(t.jumlah)}
        </p>
      </div>

      <details className="mt-2">
        <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-teal-tengah">
          Ubah atau hapus
        </summary>
        <div className="mt-2 space-y-4">
          <FormAksi
            action={ubahTransaksi}
            tombol="Simpan perubahan"
            hidden={{ rt: rumahTanggaId, transaksi_id: t.id }}
            fields={isianTransaksi(kantong, hariIni, t)}
          />
          <details className="rounded-tombol bg-coral-pucat p-3">
            <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-teks-coral">
              Hapus transaksi ini
            </summary>
            <div className="mt-2 space-y-3">
              <p className="text-sm text-tinta">
                Transaksi {formatRupiah(t.jumlah)} di “{namaKantong}” akan
                dihapus dan tidak bisa dikembalikan. Yakin?
              </p>
              <FormAksi
                action={hapusTransaksi}
                tombol="Ya, hapus transaksi ini"
                varian="bahaya"
                hidden={{ rt: rumahTanggaId, transaksi_id: t.id }}
              />
            </div>
          </details>
        </div>
      </details>
    </li>
  );
}
