// Grafik "Laju" satu kantong untuk bulan berjalan: garis pemakaian kumulatif
// (tebal), garis ideal (putus-putus, limit dibagi rata sepanjang bulan), dan
// garis limit (putus-putus, merah). Hanya menggambar; angkanya dari
// susunLaju() di src/lib/detail-kantong.ts.
//
// Grafik hanyalah gambar: semua angka pentingnya juga tertulis sebagai teks
// di bawahnya (terpakai, ideal hari ini, limit), jadi tidak bergantung pada
// warna atau garis.

import { formatRupiah } from "@/lib/format";
import { tanggalPendek, awalBulan, akhirBulan } from "@/lib/laporan";
import type { Laju } from "@/lib/detail-kantong";

const LEBAR = 320;
const TINGGI = 150;
const KIRI = 8;
const KANAN = 8;
const ATAS = 10;
const BAWAH = 8;

export default function LajuGrafik({
  laju,
  limit,
  hariIni,
}: {
  laju: Laju;
  limit: number;
  hariIni: string;
}) {
  const { hariTotal, hariBerjalan, kumulatif, maksY } = laju;
  const lebarDalam = LEBAR - KIRI - KANAN;
  const tinggiDalam = TINGGI - ATAS - BAWAH;
  const x = (hari: number) =>
    KIRI + (hariTotal === 1 ? 0 : ((hari - 1) / (hariTotal - 1)) * lebarDalam);
  const y = (nilai: number) => ATAS + tinggiDalam * (1 - nilai / maksY);

  const titik = kumulatif.map((v, i) => `${x(i + 1).toFixed(1)},${y(v).toFixed(1)}`);
  const terakhir = kumulatif[kumulatif.length - 1] ?? 0;
  const area =
    kumulatif.length > 1
      ? `${x(1).toFixed(1)},${y(0).toFixed(1)} ${titik.join(" ")} ${x(hariBerjalan).toFixed(1)},${y(0).toFixed(1)}`
      : "";

  const ringkas = `Pemakaian sampai ${tanggalPendek(hariIni)}: ${formatRupiah(terakhir)}. Garis ideal hari ini: ${formatRupiah(laju.idealHariIni)}. Limit bulan ini: ${formatRupiah(limit)}.`;

  return (
    <div>
      <svg
        role="img"
        aria-label={ringkas}
        viewBox={`0 0 ${LEBAR} ${TINGGI}`}
        className="h-auto w-full"
        fill="none"
      >
        {/* dasar (nol) */}
        <line
          x1={KIRI}
          x2={LEBAR - KANAN}
          y1={y(0)}
          y2={y(0)}
          className="stroke-batang-kosong"
          strokeWidth="1"
        />
        {/* ideal: dari hari ke-1 sampai akhir bulan */}
        <line
          x1={x(1)}
          y1={y(limit / hariTotal)}
          x2={x(hariTotal)}
          y2={y(limit)}
          className="stroke-teks-sekunder"
          strokeWidth="1.75"
          strokeDasharray="5 4"
        />
        {/* limit */}
        <line
          x1={KIRI}
          x2={LEBAR - KANAN}
          y1={y(limit)}
          y2={y(limit)}
          className="stroke-teks-coral"
          strokeWidth="1.75"
          strokeDasharray="2 4"
          strokeLinecap="round"
        />
        {area && <polygon points={area} className="fill-mint/60" />}
        {kumulatif.length > 1 && (
          <polyline
            points={titik.join(" ")}
            className="stroke-teal-tengah"
            strokeWidth="3"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        )}
        <circle
          cx={x(hariBerjalan)}
          cy={y(terakhir)}
          r="4.5"
          className="fill-teal-tengah stroke-white"
          strokeWidth="2"
        />
      </svg>

      <div className="mt-1 flex justify-between text-[11px] font-semibold text-teks-sekunder">
        <span>{tanggalPendek(awalBulan(hariIni))}</span>
        <span>{tanggalPendek(akhirBulan(hariIni))}</span>
      </div>

      <ul className="mt-3 space-y-1.5 text-xs text-tinta">
        <li className="flex items-center gap-2">
          <span aria-hidden="true" className="h-[3px] w-6 shrink-0 rounded-full bg-teal-tengah" />
          <span>
            Terpakai sampai hari ini:{" "}
            <span className="font-bold">{formatRupiah(terakhir)}</span>
          </span>
        </li>
        <li className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="h-0 w-6 shrink-0 border-t-2 border-dashed border-teks-sekunder"
          />
          <span>
            Ideal hari ini:{" "}
            <span className="font-bold">{formatRupiah(laju.idealHariIni)}</span>
          </span>
        </li>
        <li className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="h-0 w-6 shrink-0 border-t-2 border-dotted border-teks-coral"
          />
          <span>
            Limit bulan ini: <span className="font-bold">{formatRupiah(limit)}</span>
          </span>
        </li>
      </ul>
    </div>
  );
}
