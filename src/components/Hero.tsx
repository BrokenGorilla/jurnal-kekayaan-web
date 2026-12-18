// Hero: kartu gradien teal di puncak Beranda (gaya "Jurnal Kekayaan v1").
// Isinya: label mint kecil, angka besar 36px, cincin persen di kanan (opsional),
// dan chip ringkasan 3 kolom (putih tembus pandang 12%). Komponen ini hanya
// menggambar; angkanya dihitung di halaman dari data yang sudah ada.
//
// Warna dan bentuk berasal dari token di src/app/globals.css (kelas
// `latar-hero`, `rounded-hero`, `text-mint`, ...).

import CincinPersen from "@/components/CincinPersen";
import type { Status } from "@/lib/anggaran";

export type ChipHero = { label: string; nilai: string };

export default function Hero({
  label,
  angka,
  cincin,
  chip,
}: {
  label: string;
  angka: string;
  // Cincin persen di kanan. `teks` = isi tengah, mis. "77%".
  cincin?: { persen: number; status: Status; teks: string };
  // Maksimal 3 chip; kolomnya tetap 3.
  chip?: ChipHero[];
}) {
  return (
    <section
      aria-label={label}
      className="latar-hero rounded-hero p-4 text-white"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-mint">{label}</p>
          {/* 36px; angka yang sangat panjang (>11 karakter, mis. Rp10.285.000)
              diperkecil ke 30px agar tidak terpotong di layar sempit. */}
          <p
            className={`mt-1 break-words font-bold leading-tight tracking-tight ${angka.length > 11 ? "text-3xl" : "text-4xl"}`}
          >
            {angka}
          </p>
        </div>
        {cincin && (
          <CincinPersen
            persen={cincin.persen}
            status={cincin.status}
            ukuran={72}
            tebal={7}
            gelap
          >
            <span className="text-[15px] font-extrabold">{cincin.teks}</span>
          </CincinPersen>
        )}
      </div>

      {chip && chip.length > 0 && (
        <dl className="mt-4 grid grid-cols-3 gap-2">
          {chip.map((c) => (
            <div
              key={c.label}
              className="min-w-0 rounded-tombol bg-white/12 px-2 py-2"
            >
              <dt className="text-[11px] font-semibold text-white">{c.label}</dt>
              <dd
                className={`mt-0.5 break-words font-bold leading-snug ${c.nilai.length > 11 ? "text-[11px]" : "text-xs"}`}
              >
                {c.nilai}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
