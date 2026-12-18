// Kartu satu kantong di Beranda: terpakai vs limit, bilah kemajuan, sisa,
// dan tanda peringatan. Komponen ini hanya menggambar; semua angka dan
// aturan peringatan datang dari src/lib/anggaran.ts.
//
// Warna TIDAK dipakai sendirian: tanda peringatan selalu disertai tulisan
// ("Mendekati limit" / "Melebihi limit") dan bilah punya label teks, supaya
// jelas juga bagi yang sulit membedakan warna.

import { kelasKartu } from "@/components/gaya";
import {
  lebarBilah,
  NAMA_PERIODE,
  persenTerpakai,
  ringkasPeringatan,
  type BarisPeriode,
  type Status,
} from "@/lib/anggaran";
import { formatRupiah } from "@/lib/format";

export type DataKantong = {
  id: string;
  nama: string;
  variabel: boolean;
  // Sudah dihitung oleh susunPeriode(): 3 baris untuk kantong variabel, 1
  // baris (bulanan) untuk yang lain.
  periode: BarisPeriode[];
};

const WARNA_BILAH: Record<Status, string> = {
  aman: "bg-emerald-500",
  dekat: "bg-amber-500",
  lewat: "bg-red-600",
};

const WARNA_TEKS_SISA: Record<Status, string> = {
  aman: "text-slate-600",
  dekat: "text-amber-800",
  lewat: "text-red-700",
};

function Lencana({
  status,
  pemicu,
  tampilkanPeriode,
}: {
  status: Status;
  pemicu: BarisPeriode["periode"][];
  tampilkanPeriode: boolean;
}) {
  if (status === "aman") return null;
  const teks = status === "lewat" ? "Melebihi limit" : "Mendekati limit";
  const kelas =
    status === "lewat"
      ? "bg-red-100 text-red-800"
      : "bg-amber-100 text-amber-900";
  return (
    <span
      className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${kelas}`}
    >
      {teks}
      {tampilkanPeriode && pemicu.length > 0 && (
        <>
          {" "}
          · {pemicu.map((p) => NAMA_PERIODE[p].toLowerCase()).join(", ")}
        </>
      )}
    </span>
  );
}

export default function KartuKantong({ kantong }: { kantong: DataKantong }) {
  const peringatan = ringkasPeringatan(kantong.periode);

  return (
    <li className={kelasKartu + " space-y-3"}>
      <div className="flex items-start justify-between gap-3">
        <p className="font-semibold">{kantong.nama}</p>
        <Lencana
          status={peringatan.status}
          pemicu={peringatan.pemicu}
          tampilkanPeriode={kantong.variabel}
        />
      </div>

      {kantong.periode.map((p) => {
        const persen = persenTerpakai(p.terpakai, p.limit);
        const selisih = p.limit - p.terpakai;
        return (
          <div key={p.periode}>
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span className="font-medium">{NAMA_PERIODE[p.periode]}</span>
              <span className="text-slate-600">
                <span className="font-semibold text-slate-900">
                  {formatRupiah(p.terpakai)}
                </span>{" "}
                / {formatRupiah(p.limit)}
              </span>
            </div>
            <div
              role="progressbar"
              aria-label={`${NAMA_PERIODE[p.periode]} ${kantong.nama}`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.min(100, persen)}
              aria-valuetext={`${persen}% dari limit`}
              className="mt-1 h-2.5 w-full overflow-hidden rounded-full bg-slate-200"
            >
              <div
                className={`h-full rounded-full ${WARNA_BILAH[p.status]}`}
                style={{ width: `${lebarBilah(p.terpakai, p.limit)}%` }}
              />
            </div>
            <p
              className={`mt-1 flex justify-between text-xs ${WARNA_TEKS_SISA[p.status]}`}
            >
              <span>
                {selisih >= 0
                  ? `Sisa ${formatRupiah(selisih)}`
                  : `Lebih ${formatRupiah(-selisih)} dari limit`}
              </span>
              <span>{persen}%</span>
            </p>
          </div>
        );
      })}
    </li>
  );
}
