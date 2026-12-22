import Kerangka, {
  Balok,
  FormulirKerangka,
  KartuKerangka,
} from "@/components/Kerangka";
import { kelasKartu } from "@/components/gaya";

// Kerangka Aturan dan sumber email: dua bagian, masing-masing formulir + daftar.
export default function MemuatAturSumber() {
  return (
    <Kerangka>
      <div className="space-y-3">
        <Balok className="h-4 w-40" />
        <Balok className="h-8 w-56" />
      </div>
      <Balok className="h-6 w-48" />
      <div className={kelasKartu + " p-5"}>
        <FormulirKerangka isian={2} />
      </div>
      <KartuKerangka />
      <Balok className="h-6 w-40" />
      <div className={kelasKartu + " p-5"}>
        <FormulirKerangka isian={2} />
      </div>
      <KartuKerangka />
    </Kerangka>
  );
}
