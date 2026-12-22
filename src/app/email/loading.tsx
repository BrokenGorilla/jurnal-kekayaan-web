import Kerangka, { Balok } from "@/components/Kerangka";
import { kelasKartu } from "@/components/gaya";

// Kerangka Tarik email (simulasi): judul, pesan, lalu kartu-kartu email.
export default function MemuatEmail() {
  return (
    <Kerangka>
      <div className="flex items-center justify-between gap-3">
        <Balok className="h-8 w-36" />
        <Balok className="h-6 w-20" />
      </div>
      <Balok className="h-16 w-full" />
      <Balok className="h-20 w-full" />
      {Array.from({ length: 3 }, (_, i) => (
        <div key={i} className={kelasKartu + " space-y-3 p-5"}>
          <Balok className="h-5 w-32" />
          <Balok className="h-4 w-56" />
          <Balok className="h-20 w-full" />
          <Balok className="h-12 w-full" />
        </div>
      ))}
    </Kerangka>
  );
}
