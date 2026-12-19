import { kelasPesan } from "@/components/gaya";

// Kotak coral untuk galat yang membuat halaman tidak bisa ditampilkan
// (misalnya migrasi database belum dijalankan).
export default function PesanGalat({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className={kelasPesan.galat}>
      {children}
    </p>
  );
}
