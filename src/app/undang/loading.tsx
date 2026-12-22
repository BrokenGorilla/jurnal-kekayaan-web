import Kerangka, { Balok, KartuKerangka } from "@/components/Kerangka";
import { kelasKartu } from "@/components/gaya";

// Kerangka Undang anggota: judul, kartu buat kode, daftar anggota, dan kode.
export default function MemuatUndang() {
  return (
    <Kerangka>
      <div className="space-y-3">
        <Balok className="h-4 w-40" />
        <Balok className="h-8 w-48" />
        <Balok className="h-4 w-60" />
      </div>
      <div className={kelasKartu + " space-y-3 p-5"}>
        <Balok className="h-6 w-44" />
        <Balok className="h-16 w-full" />
        <Balok className="h-12 w-full" />
      </div>
      <Balok className="h-6 w-52" />
      <KartuKerangka />
      <KartuKerangka />
      <Balok className="h-6 w-52" />
      <KartuKerangka />
    </Kerangka>
  );
}
