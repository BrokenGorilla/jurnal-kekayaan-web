// Kartu satu kantong di halaman Kantong (layar pemantau). Strukturnya TETAP
// (ikon + cincin di atas, nama dua baris, lalu sisa, periode, dan status),
// sehingga semua kartu sama tinggi dan grid tidak berlubang.
//
// Angka yang tampil memakai periode TERPARAH kantong itu (harian, mingguan,
// atau bulanan, mana yang persennya paling tinggi). Warna kartu menurut
// status, dan status SELALU tertulis ("Aman", "Mendekati limit",
// "Melebihi limit"), tidak hanya warna.

import Link from "next/link";
import CincinPersen from "@/components/CincinPersen";
import IkonKantong from "@/components/IkonKantong";
import { NAMA_PERIODE, type Status } from "@/lib/anggaran";
import { formatRupiah } from "@/lib/format";
import { periodeTerparah, TEKS_STATUS, type DataKantong } from "@/lib/tampilan";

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
  const t = periodeTerparah(kantong.periode);
  const selisih = t.limit - t.terpakai;
  const g = GAYA[t.status];

  return (
    <li className="flex">
      <Link
        href={href}
        aria-label={`${kantong.nama}, ${TEKS_STATUS[t.status]}. Buka detail kantong.`}
        className={`flex w-full flex-col rounded-kartu p-3.5 shadow-sm shadow-teal-gelap/5 ${g.kartu}`}
      >
        <div className="flex items-start justify-between gap-2">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-ikon bg-mint text-teal-gelap">
            <IkonKantong nama={kantong.nama} ikon={kantong.ikon} />
          </span>
          <CincinPersen
            persen={t.persen}
            status={t.status}
            ukuran={46}
            tebal={5}
          >
            <span className="text-[11px] font-extrabold text-tinta">
              {t.persen}%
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
          {NAMA_PERIODE[t.periode].toLowerCase()}
        </p>
        <p className={`mt-1.5 text-xs font-bold ${g.teks}`}>
          {TEKS_STATUS[t.status]}
        </p>
      </Link>
    </li>
  );
}
