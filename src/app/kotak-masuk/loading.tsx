import Kerangka, { Balok, KartuKerangka } from "@/components/Kerangka";

// Kerangka Kotak masuk: judul, lalu beberapa kartu transaksi.
export default function MemuatKotakMasuk() {
  return (
    <Kerangka>
      <div className="space-y-3">
        <Balok className="h-4 w-40" />
        <Balok className="h-8 w-44" />
        <Balok className="h-4 w-52" />
      </div>
      <KartuKerangka />
      <KartuKerangka />
      <KartuKerangka />
    </Kerangka>
  );
}
