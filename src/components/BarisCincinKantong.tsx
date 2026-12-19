"use client";

// Baris cincin kantong di Beranda: bisa digeser ke samping, urut persen
// tertinggi dulu. Mengetuk sebuah cincin membuka lembar bawah (bottom sheet)
// berisi rincian harian/mingguan/bulanan kantong itu. Tidak ada halaman baru:
// lembar ini memakai elemen <dialog> bawaan browser, jadi tombol Esc, fokus
// keyboard, dan pengembalian fokus sudah ditangani browser.
//
// "use client" karena perlu mengingat kantong mana yang sedang dibuka.

import { useId, useRef, useState } from "react";
import CincinPersen from "@/components/CincinPersen";
import IkonKantong from "@/components/IkonKantong";
import RincianKantong from "@/components/RincianKantong";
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
}: {
  // Sudah diurutkan oleh halaman (persen tertinggi dulu).
  kantong: DataKantong[];
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [dipilih, setDipilih] = useState<DataKantong | null>(null);
  const idJudul = useId();

  function buka(k: DataKantong) {
    setDipilih(k);
    dialogRef.current?.showModal();
  }

  return (
    <>
      <ul className="-mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-2 [scrollbar-width:thin]">
        {kantong.map((k) => {
          const terparah = periodeTerparah(k.periode);
          return (
            <li key={k.id} className="shrink-0 snap-start">
              <button
                type="button"
                onClick={() => buka(k)}
                aria-haspopup="dialog"
                className="flex min-h-11 w-[84px] flex-col items-center gap-1 rounded-tombol px-1 py-1.5 text-center"
              >
                <CincinPersen
                  persen={terparah.persen}
                  status={terparah.status}
                  ukuran={58}
                  tebal={5}
                >
                  <span className="grid h-10 w-10 place-items-center rounded-full bg-white text-teal-gelap shadow-sm shadow-teal-gelap/10">
                    <IkonKantong nama={k.nama} ukuran={22} />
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
              </button>
            </li>
          );
        })}
      </ul>

      <dialog
        ref={dialogRef}
        aria-labelledby={idJudul}
        className="lembar"
        onClose={() => setDipilih(null)}
        // Ketuk di luar isi lembar (di latar gelap) = tutup.
        onClick={(e) => {
          if (e.target === dialogRef.current) dialogRef.current?.close();
        }}
      >
        {dipilih && (
          <div className="p-5">
            <div className="mb-4 flex items-center gap-3">
              <span
                aria-hidden="true"
                className="grid h-10 w-10 shrink-0 place-items-center rounded-ikon bg-mint text-teal-gelap"
              >
                <IkonKantong nama={dipilih.nama} />
              </span>
              <h2
                id={idJudul}
                className="min-w-0 flex-1 break-words text-lg font-extrabold text-tinta"
              >
                {dipilih.nama}
              </h2>
              <button
                type="button"
                onClick={() => dialogRef.current?.close()}
                className="min-h-11 shrink-0 rounded-tombol bg-latar px-4 text-sm font-semibold text-tinta"
              >
                Tutup
              </button>
            </div>
            <RincianKantong kantong={dipilih} />
          </div>
        )}
      </dialog>
    </>
  );
}
