// Ikon lonceng di header Beranda, dengan angka jumlah transaksi yang masih
// menunggu di kotak masuk. Tautan ke halaman Kotak masuk. Tanpa angka bila 0.

import Link from "next/link";
import { teksLencana } from "@/lib/impor";

export default function LencanaKotakMasuk({
  jumlah,
  href,
}: {
  jumlah: number;
  href: string;
}) {
  return (
    <Link
      href={href}
      aria-label={
        jumlah > 0
          ? `Kotak masuk: ${jumlah} transaksi menunggu dikategorikan`
          : "Kotak masuk: kosong"
      }
      className="relative grid min-h-11 min-w-11 shrink-0 place-items-center rounded-full bg-white text-teal-gelap shadow-sm shadow-teal-gelap/5"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        width="22"
        height="22"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9Z" />
        <path d="M10 20a2 2 0 0 0 4 0" />
      </svg>
      {jumlah > 0 && (
        <span
          aria-hidden="true"
          className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-teks-coral px-1 text-[11px] font-extrabold text-white"
        >
          {teksLencana(jumlah)}
        </span>
      )}
    </Link>
  );
}
