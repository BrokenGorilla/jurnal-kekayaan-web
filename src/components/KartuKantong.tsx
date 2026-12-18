// Kartu satu kantong di Beranda: terpakai vs limit, bilah kemajuan, sisa,
// dan tanda peringatan. Komponen ini hanya menggambar; semua angka dan
// aturan peringatan datang dari src/lib/anggaran.ts.
//
// Warna TIDAK dipakai sendirian: tanda peringatan selalu disertai tulisan
// ("Mendekati limit" / "Melebihi limit") dan bilah punya label teks, supaya
// jelas juga bagi yang sulit membedakan warna.
//
// Status kartu: aman = putih, mendekati limit (>=90%) = kuning pucat,
// melebihi limit (>=100%) = coral pucat.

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

// Semua pilihan warna per status ada di sini (satu tempat). Pasangan teks
// dan latar sudah dicek ≥ 4,5:1 (AA).
const GAYA: Record<
  Status,
  { kartu: string; bilah: string; sisa: string; lencana: string }
> = {
  aman: {
    kartu: "bg-white",
    bilah: "bg-hijau-ok",
    sisa: "text-teks-sekunder",
    lencana: "",
  },
  dekat: {
    kartu: "bg-kuning-pucat",
    bilah: "bg-teks-kuning",
    sisa: "text-teks-kuning",
    lencana: "bg-kuning text-teal-gelap",
  },
  lewat: {
    kartu: "bg-coral-pucat",
    bilah: "bg-teks-coral",
    sisa: "text-teks-coral",
    lencana: "bg-coral text-teal-gelap",
  },
};

export default function KartuKantong({ kantong }: { kantong: DataKantong }) {
  const peringatan = ringkasPeringatan(kantong.periode);
  const gaya = GAYA[peringatan.status];
  const teksLencana =
    peringatan.status === "lewat" ? "Melebihi limit" : "Mendekati limit";

  return (
    <li
      className={`rounded-kartu p-3.5 shadow-sm shadow-teal-gelap/5 ${gaya.kartu}`}
    >
      <p className="break-words text-[15px] font-bold leading-snug text-tinta">
        {kantong.nama}
      </p>

      {peringatan.status !== "aman" && (
        <p
          className={`mt-1.5 inline-block rounded-full px-2.5 py-1 text-xs font-bold leading-tight ${gaya.lencana}`}
        >
          {teksLencana}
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
      )}

      <div className="mt-3 space-y-3">
        {kantong.periode.map((p) => {
          const persen = persenTerpakai(p.terpakai, p.limit);
          const selisih = p.limit - p.terpakai;
          const g = GAYA[p.status];
          return (
            <div key={p.periode}>
              <div className="flex items-baseline justify-between gap-1 text-xs">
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
                className="mt-1 h-2.5 w-full overflow-hidden rounded-full bg-tinta/10"
              >
                <div
                  className={`h-full rounded-full ${g.bilah}`}
                  style={{ width: `${lebarBilah(p.terpakai, p.limit)}%` }}
                />
              </div>
              <p className="mt-1 text-sm font-bold text-tinta">
                {formatRupiah(p.terpakai)}
              </p>
              <p className="text-xs text-teks-sekunder">
                dari {formatRupiah(p.limit)}
              </p>
              <p className={`text-xs font-semibold ${g.sisa}`}>
                {selisih >= 0
                  ? `Sisa ${formatRupiah(selisih)}`
                  : `Lebih ${formatRupiah(-selisih)} dari limit`}
              </p>
            </div>
          );
        })}
      </div>
    </li>
  );
}
