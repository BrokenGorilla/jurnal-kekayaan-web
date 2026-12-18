// Hero: kartu gradien teal di puncak Beranda (gaya "Jurnal Kekayaan v1").
// Isinya: label mint kecil, angka besar 36px, dan chip ringkasan 3 kolom
// (putih tembus pandang 12%). Komponen ini hanya menggambar; angkanya
// dihitung di halaman dari data yang sudah ada.
//
// Warna dan bentuk berasal dari token di src/app/globals.css (kelas
// `latar-hero`, `rounded-hero`, `text-mint`, ...).

export type ChipHero = { label: string; nilai: string };

export default function Hero({
  label,
  angka,
  keterangan,
  chip,
}: {
  label: string;
  angka: string;
  // Baris kecil di bawah angka (opsional).
  keterangan?: string;
  // Maksimal 3 chip; kolomnya mengikuti jumlah chip.
  chip?: ChipHero[];
}) {
  return (
    <section
      aria-label={label}
      className="latar-hero rounded-hero p-4 text-white"
    >
      {/* Teks dibatasi lebarnya agar tidak masuk ke area gradien terang. */}
      <p className="max-w-[75%] text-xs font-semibold text-mint">{label}</p>
      <p className="mt-1 max-w-[85%] break-words text-4xl font-bold leading-tight tracking-tight">
        {angka}
      </p>
      {keterangan && (
        <p className="mt-1 max-w-[75%] text-sm text-white">{keterangan}</p>
      )}

      {chip && chip.length > 0 && (
        <dl className="mt-4 grid grid-cols-3 gap-2">
          {chip.map((c) => (
            <div
              key={c.label}
              className="min-w-0 rounded-tombol bg-white/12 px-2.5 py-2"
            >
              <dt className="text-[11px] font-semibold text-white">{c.label}</dt>
              <dd className="mt-0.5 break-words text-[13px] font-bold">
                {c.nilai}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
