import { kelasKartu } from "@/components/gaya";

// Rencana: fiturnya belum dibuat. Halaman ini hanya penanda supaya tab
// "Rencana" di navigasi bawah tidak mengarah ke halaman yang hilang.
export default function Rencana() {
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-extrabold">Rencana</h1>
      <div className={kelasKartu + " space-y-2 p-6 text-center"}>
        <p className="text-lg font-extrabold text-tinta">Segera hadir</p>
        <p className="text-sm text-teks-sekunder">
          Fitur Rencana sedang dipersiapkan. Untuk sekarang, pantau pengeluaran
          lewat Beranda, Kantong, dan Laporan.
        </p>
      </div>
    </section>
  );
}
