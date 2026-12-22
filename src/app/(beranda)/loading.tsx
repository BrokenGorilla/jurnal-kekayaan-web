import Kerangka, {
  Balok,
  FormulirKerangka,
  KartuKerangka,
} from "@/components/Kerangka";
import { kelasKartu } from "@/components/gaya";

// Kerangka Beranda, tampil selama page.tsx di folder ini mengambil data.
//
// Kenapa di folder (beranda)? loading.tsx berlaku untuk foldernya DAN semua
// folder di dalamnya. Kalau ditaruh langsung di src/app, kerangka Beranda ikut
// muncul di /mulai, /masuk, dan /daftar. Nama folder dalam tanda kurung tidak
// ikut menjadi alamat, jadi Beranda tetap di "/".
export default function MemuatBeranda() {
  return (
    <Kerangka>
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-2">
          <Balok className="h-3 w-32" />
          <Balok className="h-7 w-28" />
        </div>
        <Balok className="h-9 w-16" />
      </div>

      {/* Hero */}
      <Balok className="h-40 w-full" />

      {/* Baris cincin kantong */}
      <Balok className="h-6 w-24" />
      <div className="flex gap-2 overflow-hidden">
        {Array.from({ length: 5 }, (_, i) => (
          <div
            key={i}
            className="flex h-[128px] w-[84px] shrink-0 flex-col items-center gap-2 py-1.5"
          >
            <div className="h-[58px] w-[58px] rounded-full bg-batang-kosong" />
            <Balok className="h-3 w-14" />
            <Balok className="h-3 w-8" />
          </div>
        ))}
      </div>

      {/* Tautan "Tarik dari email" */}
      <KartuKerangka />

      {/* id="catat" sengaja sama dengan formulir aslinya, supaya tombol "+"
          (alamat /#catat) punya tujuan gulir sejak kerangka tampil. */}
      <div id="catat" className={kelasKartu + " scroll-mt-4 p-5"}>
        <Balok className="mb-4 h-6 w-44" />
        <FormulirKerangka isian={4} />
      </div>

      {/* Transaksi terbaru */}
      <Balok className="h-6 w-40" />
      <KartuKerangka />
      <KartuKerangka />
      <KartuKerangka />
    </Kerangka>
  );
}
