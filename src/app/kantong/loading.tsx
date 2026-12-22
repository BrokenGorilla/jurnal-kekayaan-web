import Kerangka, { Balok } from "@/components/Kerangka";
import { kelasKartu } from "@/components/gaya";

// Kerangka halaman Kantong: ringkasan, tiga pil saringan, dan grid dua kolom.
export default function MemuatKantong() {
  return (
    <Kerangka>
      <div className="flex items-center justify-between gap-3">
        <Balok className="h-8 w-28" />
        <Balok className="h-11 w-24" />
      </div>

      <Balok className="h-40 w-full" />

      <div className="flex gap-2">
        <Balok className="h-11 w-24" />
        <Balok className="h-11 w-24" />
        <Balok className="h-11 w-24" />
      </div>

      <div className="grid grid-cols-2 gap-3">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className={kelasKartu + " h-[202px] space-y-3 p-3.5"}>
            <div className="flex justify-between">
              <Balok className="h-10 w-10" />
              <div className="h-[46px] w-[46px] rounded-full bg-batang-kosong" />
            </div>
            <Balok className="h-4 w-24" />
            <Balok className="h-4 w-20" />
            <Balok className="h-3 w-14" />
          </div>
        ))}
      </div>
    </Kerangka>
  );
}
