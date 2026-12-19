// Rincian satu kantong: tulisan status dan satu bilah per periode
// (harian / mingguan / bulanan) dengan terpakai, limit, dan sisa.
// Dipakai di halaman detail kantong (/kantong/[id]). Hanya menggambar; angka dan aturan status
// datang dari src/lib/anggaran.ts.
//
// Warna TIDAK dipakai sendirian: status selalu tertulis, dan tiap bilah
// punya persen dan sisa dalam bentuk teks.

import {
  lebarBilah,
  NAMA_PERIODE,
  persenTerpakai,
  ringkasPeringatan,
  type Status,
} from "@/lib/anggaran";
import { formatRupiah } from "@/lib/format";
import { TEKS_STATUS, type DataKantong } from "@/lib/tampilan";

const GAYA: Record<
  Status,
  { bilah: string; sisa: string; lencana: string }
> = {
  aman: {
    bilah: "bg-hijau-ok",
    sisa: "text-teks-sekunder",
    lencana: "bg-mint text-teal-gelap",
  },
  dekat: {
    bilah: "bg-teks-kuning",
    sisa: "text-teks-kuning",
    lencana: "bg-kuning text-teal-gelap",
  },
  lewat: {
    bilah: "bg-teks-coral",
    sisa: "text-teks-coral",
    lencana: "bg-coral text-teal-gelap",
  },
};

export default function RincianKantong({ kantong }: { kantong: DataKantong }) {
  const peringatan = ringkasPeringatan(kantong.periode);

  return (
    <div className="space-y-4">
      <p
        className={`inline-block rounded-full px-3 py-1 text-xs font-bold ${GAYA[peringatan.status].lencana}`}
      >
        {TEKS_STATUS[peringatan.status]}
        {kantong.variabel && peringatan.pemicu.length > 0 && (
          <>
            {" "}
            ·{" "}
            {peringatan.pemicu
              .map((p) => NAMA_PERIODE[p].toLowerCase())
              .join(", ")}
          </>
        )}
      </p>

      {kantong.periode.map((p) => {
        const persen = persenTerpakai(p.terpakai, p.limit);
        const selisih = p.limit - p.terpakai;
        const g = GAYA[p.status];
        return (
          <div key={p.periode}>
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span className="font-semibold text-teks-sekunder">
                {NAMA_PERIODE[p.periode]}
              </span>
              <span className="font-bold text-tinta">{persen}%</span>
            </div>
            <div
              role="progressbar"
              aria-label={`${NAMA_PERIODE[p.periode]} ${kantong.nama}`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.min(100, persen)}
              aria-valuetext={`${persen}% dari limit`}
              className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-tinta/10"
            >
              <div
                className={`h-full rounded-full ${g.bilah}`}
                style={{ width: `${lebarBilah(p.terpakai, p.limit)}%` }}
              />
            </div>
            <div className="mt-1.5 flex items-baseline justify-between gap-2 text-sm">
              <span className="text-tinta">
                <span className="font-bold">{formatRupiah(p.terpakai)}</span>{" "}
                <span className="text-teks-sekunder">
                  dari {formatRupiah(p.limit)}
                </span>
              </span>
              <span className={`text-xs font-semibold ${g.sisa}`}>
                {selisih >= 0
                  ? `Sisa ${formatRupiah(selisih)}`
                  : `Lebih ${formatRupiah(-selisih)} dari limit`}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
