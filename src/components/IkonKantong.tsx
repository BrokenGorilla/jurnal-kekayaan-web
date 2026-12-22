// Ikon kantong: SVG sebaris (tanpa pustaka ikon), 24x24, garis 2.
// Ikon = pilihan pengguna (kolom `ikon`) bila ada; kalau kosong, dipilih dari
// kata kunci pada nama kantong (lihat pilihIkon di src/lib/tampilan.ts). Ikon hanya hiasan: nama kantong selalu tertulis di
// dekatnya, jadi disembunyikan dari pembaca layar (aria-hidden).

import { pilihIkon, type KunciIkon } from "@/lib/tampilan";

const PATH_IKON: Record<KunciIkon, string> = {
  dapur: "M3 9h18l-2 11H5L3 9z M8 9l4-6 4 6",
  listrik: "M13 2L4 14h7l-1 8 9-12h-7l1-8z",
  mobil: "M5 15l1.5-5h11L19 15 M3 15h18v4H3z M7 19v2 M17 19v2",
  tameng: "M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z",
  hati: "M12 20s-8-5-8-11a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 6-8 11-8 11z",
  sehat: "M9 3h6v6h6v6h-6v6H9v-6H3V9h6z",
  rumah: "M3 11l9-7 9 7v9H3z M9 20v-6h6v6",
  payung: "M3 12a9 9 0 0 1 18 0z M12 12v6a2 2 0 0 0 4 0",
  dompet: "M3 7h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H3z M3 7l12-4v4 M16 14h.01",
  makan: "M7 3v18 M4 3v5a3 3 0 0 0 6 0V3 M17 21V3c-2 2-3 5-3 8h3",
};

export default function IkonKantong({
  nama,
  ikon,
  ukuran = 24,
}: {
  // Nama kantong (dipakai memilih ikon bila `ikon` kosong).
  nama: string;
  // Pilihan pengguna; null/undefined = otomatis dari nama.
  ikon?: string | null;
  ukuran?: number;
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width={ukuran}
      height={ukuran}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={PATH_IKON[pilihIkon(nama, ikon)]} />
    </svg>
  );
}
