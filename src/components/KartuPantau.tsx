// Kartu satu kantong di halaman Kantong (layar pemantau). Strukturnya TETAP
// (ikon + cincin di atas, nama dua baris, lalu sisa, periode, dan status),
// sehingga semua kartu sama tinggi dan grid tidak berlubang.
//
// Cincin, persen, dan warna kartu selalu terhadap jatah BULANAN. Peringatan
// harian/mingguan cukup tampil sebagai tulisan ("Melebihi limit harian") dan
// angka sisa/lewat periode itu. Status SELALU tertulis, tidak hanya warna.

import Link from "next/link";
import CincinPersen from "@/components/CincinPersen";
import IkonKantong from "@/components/IkonKantong";
import { NAMA_PERIODE, type Status } from "@/lib/anggaran";
import { formatRupiah } from "@/lib/format";
import { ringkasKartu, type DataKantong } from "@/lib/tampilan";

// Kartu: aman putih, >=90% kuning pucat, >=100% coral pucat.
const GAYA: Record<Status, { kartu: string; teks: string }> = {
  aman: { kartu: "bg-white", teks: "text-teal-tengah" },
  dekat: { kartu: "bg-kuning-pucat", teks: "text-teks-kuning" },
  lewat: { kartu: "bg-coral-pucat", teks: "text-teks-coral" },
};

export default function KartuPantau({
  kantong,
  href,
}: {
  kantong: DataKantong;
  // Tujuan saat kartu diketuk: halaman detail kantong.
  href: string;
}) {
  const r = ringkasKartu(kantong.periode);
  const selisih = r.periode.limit - r.periode.terpakai;
  const g = GAYA[r.statusBulan];

  return (
    <li className="flex">
      <Link
        href={href}
        aria-label={`${kantong.nama}, ${r.teksPeringatan}. Buka detail kantong.`}
        className={`flex w-full flex-col rounded-kartu p-3.5 shadow-sm shadow-teal-gelap/5 ${g.kartu}`}
      >
        <div className="flex items-start justify-between gap-2">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-ikon bg-mint text-teal-gelap">
            <IkonKantong nama={kantong.nama} ikon={kantong.ikon} />
          </span>
          <CincinPersen
            persen={r.persen}
            status={r.statusBulan}
            ukuran={46}
            tebal={5}
          >
            <span className="text-[11px] font-extrabold text-tinta">
              {r.persen}%
            </span>
          </CincinPersen>
        </div>

        <p className="mt-3 line-clamp-2 min-h-[2.6rem] break-words text-[15px] font-bold leading-snug text-tinta">
          {kantong.nama}
        </p>

        <p className="mt-2 text-sm font-extrabold text-tinta">
          {selisih >= 0
            ? `Sisa ${formatRupiah(selisih)}`
            : `Lewat ${formatRupiah(-selisih)}`}
        </p>
        <p className="text-xs text-teks-sekunder">
          {NAMA_PERIODE[r.periode.periode].toLowerCase()}
        </p>
        <p className={`mt-1.5 text-xs font-bold ${GAYA[r.statusPeringatan].teks}`}>
          {r.teksPeringatan}
        </p>
      </Link>
    </li>
  );
}
