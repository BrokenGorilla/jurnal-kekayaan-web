// Cincin persen: lingkaran dengan busur yang terisi sesuai persen, dan
// isi di tengahnya (ikon atau angka). Hanya menggambar; persen dan status
// datang dari src/lib/anggaran.ts.
//
// Warna busur memakai warna teks status (bukan kuning/coral terang) supaya
// busur tetap jelas di atas latar putih. Persen juga selalu tertulis.

import type { Status } from "@/lib/anggaran";

const WARNA_BUSUR: Record<Status, string> = {
  aman: "stroke-hijau-ok",
  dekat: "stroke-teks-kuning",
  lewat: "stroke-teks-coral",
};

export default function CincinPersen({
  persen,
  status,
  ukuran,
  tebal,
  gelap = false,
  children,
}: {
  // Boleh lebih dari 100; busur dipotong di 100.
  persen: number;
  status: Status;
  ukuran: number;
  tebal: number;
  // true = dipakai di atas latar gelap (hero): busur putih, jalur tembus pandang.
  gelap?: boolean;
  children?: React.ReactNode;
}) {
  const radius = (ukuran - tebal) / 2;
  const keliling = 2 * Math.PI * radius;
  const terisi = Math.min(100, Math.max(0, persen));
  const tengah = ukuran / 2;

  return (
    <div
      className="relative grid shrink-0 place-items-center"
      style={{ width: ukuran, height: ukuran }}
    >
      <svg
        aria-hidden="true"
        width={ukuran}
        height={ukuran}
        viewBox={`0 0 ${ukuran} ${ukuran}`}
        className="absolute inset-0 -rotate-90"
        fill="none"
        strokeWidth={tebal}
      >
        <circle
          cx={tengah}
          cy={tengah}
          r={radius}
          className={gelap ? "stroke-white/25" : "stroke-latar"}
        />
        {terisi > 0 && (
          <circle
            cx={tengah}
            cy={tengah}
            r={radius}
            strokeLinecap="round"
            strokeDasharray={keliling}
            strokeDashoffset={keliling * (1 - terisi / 100)}
            className={gelap ? "stroke-white" : WARNA_BUSUR[status]}
          />
        )}
      </svg>
      <div className="relative grid place-items-center">{children}</div>
    </div>
  );
}
