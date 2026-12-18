// Lingkaran kecil berinisial anggota rumah tangga di pojok kanan header
// Beranda: bertumpuk sedikit, paling banyak 3, sisanya badge "+N".
// Hanya SATU huruf inisial per orang; email tidak pernah ditampilkan.
// Seluruh kelompok adalah tautan ke halaman Anggota/Undang yang sudah ada.

import Link from "next/link";
import { inisial } from "@/lib/tampilan";

const MAKS_LINGKARAN = 3;

// Latar lingkaran bergantian; semua pasangan teks-latar ≥ 4,5:1.
const WARNA = [
  "bg-mint text-teal-gelap",
  "bg-kuning text-teal-gelap",
  "bg-coral-pucat text-teks-coral",
];

export default function AnggotaHeader({
  nama,
  total,
  href,
}: {
  // Nama tiap anggota (hanya untuk diambil huruf pertamanya). Urutan: pengguna dulu.
  nama: string[];
  // Jumlah anggota seluruhnya.
  total: number;
  href: string;
}) {
  const tampil = nama.slice(0, MAKS_LINGKARAN);
  const sisa = Math.max(0, total - tampil.length);

  return (
    <Link
      href={href}
      aria-label={`Anggota rumah tangga: ${total} orang. Buka halaman anggota`}
      className="flex min-h-11 shrink-0 items-center rounded-full pl-2"
    >
      {tampil.map((n, i) => (
        <span
          key={i}
          aria-hidden="true"
          className={`-ml-2 grid h-9 w-9 place-items-center rounded-full text-sm font-extrabold ring-2 ring-latar ${WARNA[i % WARNA.length]}`}
        >
          {inisial(n)}
        </span>
      ))}
      {sisa > 0 && (
        <span
          aria-hidden="true"
          className="-ml-2 grid h-9 min-w-9 place-items-center rounded-full bg-teal-gelap px-1.5 text-xs font-extrabold text-white ring-2 ring-latar"
        >
          +{sisa}
        </span>
      )}
    </Link>
  );
}
