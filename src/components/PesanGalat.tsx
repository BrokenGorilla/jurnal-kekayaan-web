// Kotak merah untuk galat yang membuat halaman tidak bisa ditampilkan
// (misalnya migrasi database belum dijalankan).
export default function PesanGalat({ children }: { children: React.ReactNode }) {
  return (
    <p
      role="alert"
      className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700"
    >
      {children}
    </p>
  );
}
