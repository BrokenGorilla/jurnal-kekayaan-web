import Kerangka, {
  Balok,
  FormulirKerangka,
  KartuKerangka,
} from "@/components/Kerangka";
import { kelasKartu } from "@/components/gaya";

// Kerangka Kelola kantong. Tanpa file ini, halaman ini akan memakai kerangka
// milik folder di atasnya (daftar Kantong), yang bentuknya berbeda.
export default function MemuatKelolaKantong() {
  return (
    <Kerangka>
      <div className="space-y-3">
        <Balok className="h-4 w-40" />
        <Balok className="h-8 w-44" />
        <Balok className="h-4 w-52" />
      </div>
      <div className={kelasKartu + " p-5"}>
        <Balok className="mb-4 h-6 w-36" />
        <FormulirKerangka isian={2} />
      </div>
      <Balok className="h-6 w-32" />
      <KartuKerangka />
      <KartuKerangka />
      <KartuKerangka />
    </Kerangka>
  );
}
