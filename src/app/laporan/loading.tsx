import Kerangka, { Balok, KartuKerangka } from "@/components/Kerangka";
import { kelasKartu } from "@/components/gaya";

// Kerangka Laporan: saklar minggu/bulan, pemilih tanggal, grafik tujuh batang,
// dan daftar di bawahnya.
export default function MemuatLaporan() {
  return (
    <Kerangka>
      <Balok className="h-8 w-28" />
      <Balok className="h-[52px] w-full" />

      <div className={kelasKartu + " flex items-center gap-2"}>
        <Balok className="h-11 w-11 shrink-0" />
        <Balok className="h-11 flex-1" />
        <Balok className="h-11 w-11 shrink-0" />
      </div>

      <div className="rounded-hero bg-white p-4 shadow-sm shadow-teal-gelap/5">
        <Balok className="h-3 w-32" />
        <Balok className="mt-2 h-9 w-44" />
        <div className="mt-4 grid h-36 grid-cols-7 items-end justify-items-center">
          {["h-16", "h-24", "h-12", "h-32", "h-20", "h-28", "h-10"].map((t) => (
            <Balok key={t} className={`w-7 ${t}`} />
          ))}
        </div>
      </div>

      <Balok className="h-32 w-full" />
      <KartuKerangka />
      <KartuKerangka />
    </Kerangka>
  );
}
