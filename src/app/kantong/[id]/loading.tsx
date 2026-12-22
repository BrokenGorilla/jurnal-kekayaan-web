import Kerangka, { Balok, KartuKerangka } from "@/components/Kerangka";
import { kelasKartu } from "@/components/gaya";

// Kerangka detail satu kantong: judul, cincin besar, grafik Laju, tiga angka,
// dan daftar transaksi.
export default function MemuatDetailKantong() {
  return (
    <Kerangka>
      <div className="flex items-center gap-3">
        <div className="h-11 w-11 shrink-0 rounded-full bg-batang-kosong" />
        <Balok className="h-11 w-11 shrink-0" />
        <Balok className="h-6 w-36" />
      </div>

      <div className="flex flex-col items-center rounded-hero bg-white p-5 shadow-sm shadow-teal-gelap/5">
        <div className="h-[168px] w-[168px] rounded-full border-[16px] border-batang-kosong" />
        <Balok className="mt-4 h-8 w-48" />
      </div>

      <div className={kelasKartu + " space-y-3"}>
        <Balok className="h-6 w-32" />
        <Balok className="h-44 w-full" />
      </div>

      <div className="grid grid-cols-3 gap-2">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className={kelasKartu + " space-y-2 p-3"}>
            <Balok className="h-3 w-full" />
            <Balok className="h-4 w-2/3" />
          </div>
        ))}
      </div>

      <Balok className="h-6 w-40" />
      <KartuKerangka />
      <KartuKerangka />
    </Kerangka>
  );
}
