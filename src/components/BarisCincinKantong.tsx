// Baris cincin kantong di Beranda: bisa digeser ke samping, urut persen
// tertinggi dulu. Mengetuk sebuah cincin membuka halaman detail kantong itu
// (/kantong/[id]); rincian harian/mingguan/bulanan ada di sana.

import Link from "next/link";
import CincinPersen from "@/components/CincinPersen";
import IkonKantong from "@/components/IkonKantong";
import { periodeTerparah, TEKS_STATUS, type DataKantong } from "@/lib/tampilan";
import type { Status } from "@/lib/anggaran";

// Warna angka persen di atas latar halaman (semua ≥ 4,5:1 di atas #E4EEF0).
const WARNA_PERSEN: Record<Status, string> = {
  aman: "text-teal-tengah",
  dekat: "text-teks-kuning",
  lewat: "text-teks-coral",
};

export default function BarisCincinKantong({
  kantong,
  rumahTanggaId,
}: {
  // Sudah diurutkan oleh halaman (persen tertinggi dulu).
  kantong: DataKantong[];
  rumahTanggaId: string;
}) {
  return (
    <ul className="-mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-2 [scrollbar-width:thin]">
      {kantong.map((k) => {
        const terparah = periodeTerparah(k.periode);
        return (
          <li key={k.id} className="shrink-0 snap-start">
            <Link
              href={`/kantong/${k.id}?rt=${rumahTanggaId}`}
              aria-label={`${k.nama}, ${terparah.persen}%, ${TEKS_STATUS[terparah.status]}. Buka detail kantong.`}
              className="flex min-h-11 w-[84px] flex-col items-center gap-1 rounded-tombol px-1 py-1.5 text-center"
            >
              <CincinPersen
                persen={terparah.persen}
                status={terparah.status}
                ukuran={58}
                tebal={5}
              >
                <span className="grid h-10 w-10 place-items-center rounded-full bg-white text-teal-gelap shadow-sm shadow-teal-gelap/10">
                  <IkonKantong nama={k.nama} ikon={k.ikon} ukuran={22} />
                </span>
              </CincinPersen>
              <span className="line-clamp-2 min-h-[2.1rem] text-[11px] font-semibold leading-tight text-tinta">
                {k.nama}
              </span>
              <span
                className={`text-sm font-extrabold ${WARNA_PERSEN[terparah.status]}`}
              >
                {terparah.persen}%
              </span>
              {/* Status tertulis untuk yang tidak aman (warna saja tidak cukup). */}
              {terparah.status !== "aman" && (
                <span
                  className={`text-[10px] font-bold leading-tight ${WARNA_PERSEN[terparah.status]}`}
                >
                  {TEKS_STATUS[terparah.status]}
                </span>
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
