// Bahan untuk "kerangka" (skeleton): balok abu-abu berdenyut yang tampil
// sementara data halaman masih diambil. Dipakai oleh file loading.tsx.
// Tidak ada data di sini, jadi aman ditampilkan kapan saja.

import type { ReactNode } from "react";
import { kelasKartu } from "@/components/gaya";

// Satu balok abu-abu. Ukuran diatur lewat className, mis. "h-4 w-24".
export function Balok({ className = "" }: { className?: string }) {
  return (
    <div
      className={`max-w-full rounded-ikon bg-batang-kosong ${className}`}
    />
  );
}

// Kartu putih berisi beberapa baris abu-abu.
export function KartuKerangka({ baris = 2 }: { baris?: number }) {
  return (
    <div className={kelasKartu + " space-y-3"}>
      {Array.from({ length: baris }, (_, i) => (
        <Balok key={i} className={i % 2 === 0 ? "h-4 w-2/3" : "h-4 w-1/3"} />
      ))}
    </div>
  );
}

// Tiruan formulir: beberapa kotak isian (label + kotak 48px) dan satu tombol.
export function FormulirKerangka({ isian }: { isian: number }) {
  return (
    <div className="space-y-4">
      {Array.from({ length: isian }, (_, i) => (
        <div key={i} className="space-y-1.5">
          <Balok className="h-5 w-28" />
          <Balok className="h-12 w-full" />
        </div>
      ))}
      <Balok className="h-12 w-full" />
    </div>
  );
}

// Pembungkus semua kerangka. Pembaca layar (untuk tunanetra) cukup mendengar
// "Memuat halaman"; balok-baloknya disembunyikan karena tidak bermakna.
// Denyutnya otomatis mati bagi pengguna yang meminta gerakan dikurangi
// (diatur di globals.css).
export default function Kerangka({ children }: { children: ReactNode }) {
  return (
    <div role="status">
      <span className="sr-only">Memuat halaman</span>
      <div aria-hidden="true" className="animate-pulse space-y-5">
        {children}
      </div>
    </div>
  );
}
