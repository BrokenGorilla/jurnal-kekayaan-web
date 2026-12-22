"use client";

// Navigasi bawah. Dipasang SEKALI di layout.tsx, DI DALAM pembungkus yang sama
// dengan halaman (mx-auto max-w-[480px] px-4), jadi lebar bar-nya selalu sama
// dengan lebar kartu di semua ukuran layar. Posisinya "sticky": ikut gulir,
// lalu menempel di dasar layar.
//
// "use client" karena perlu tahu alamat halaman sekarang (usePathname) untuk
// menandai tab yang aktif, dan untuk bersembunyi di halaman Masuk/Daftar/Mulai.
//
// Urutan sekarang (sama dengan v1): Beranda | Kantong | + | Laporan | Rencana.
// MENAMBAH TAB BARU: cukup tambahkan satu objek ke ITEM_NAV
// di bawah, pada urutan yang diinginkan. Komponen di bawahnya tidak perlu
// diubah: jumlah kolom mengikuti panjang daftar. Jangan menambah tab yang
// halamannya belum ada.

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

type ItemNav = {
  id: string;
  label: string;
  href: string;
  ikon: ReactNode;
  // Kapan tab ini ditandai aktif, berdasarkan alamat halaman.
  aktifJika: (alamat: string) => boolean;
  // true = tombol bulat kuning yang menonjol (aksi utama).
  utama?: boolean;
};

function Ikon({ children }: { children: ReactNode }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width="22"
      height="22"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}

// Urutan di sini = urutan di layar (kiri ke kanan).
const ITEM_NAV: ItemNav[] = [
  {
    id: "beranda",
    label: "Beranda",
    href: "/",
    aktifJika: (alamat) => alamat === "/",
    ikon: (
      <Ikon>
        <path d="M3 11.5 12 4l9 7.5" />
        <path d="M5.5 10v9.5h13V10" />
      </Ikon>
    ),
  },
  {
    id: "kantong",
    label: "Kantong",
    href: "/kantong",
    aktifJika: (alamat) => alamat.startsWith("/kantong"),
    ikon: (
      <Ikon>
        <path d="M5 8h13.5a1.5 1.5 0 0 1 1.5 1.5V18a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18V7" />
        <path d="M5.5 8 16 4.5" />
        <circle cx="16" cy="13.75" r="1.2" />
      </Ikon>
    ),
  },
  {
    // Catat: formulir ada di Beranda (#catat); bukan halaman tersendiri.
    id: "catat",
    label: "Catat",
    href: "/#catat",
    aktifJika: () => false,
    utama: true,
    ikon: (
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        width="28"
        height="28"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
      >
        <path d="M12 5v14M5 12h14" />
      </svg>
    ),
  },
  {
    id: "laporan",
    label: "Laporan",
    href: "/laporan",
    aktifJika: (alamat) => alamat.startsWith("/laporan"),
    ikon: (
      <Ikon>
        <path d="M6 20v-7M12 20V5M18 20v-10" />
      </Ikon>
    ),
  },
  {
    id: "rencana",
    label: "Rencana",
    href: "/rencana",
    aktifJika: (alamat) => alamat.startsWith("/rencana"),
    ikon: (
      <Ikon>
        <path d="M5 21V4M5 5h12l-2.5 4L17 13H5" />
      </Ikon>
    ),
  },
];

// Halaman yang memakai navigasi (yang sudah punya rumah tangga).
function adalahHalamanAplikasi(alamat: string): boolean {
  return (
    alamat === "/" ||
    alamat.startsWith("/kantong") ||
    alamat.startsWith("/laporan") ||
    alamat.startsWith("/rencana") ||
    alamat.startsWith("/email") ||
    alamat.startsWith("/kotak-masuk") ||
    alamat.startsWith("/undang")
  );
}

// Garis kecil berdenyut di dasar tombol: "sedang membuka halaman ini".
// useLinkStatus() memberi pending = true sejak tombol ditekan sampai halaman
// (atau kerangkanya) mulai tampil. Syarat Next.js: komponen ini harus berada
// DI DALAM <Link>, karena yang dibaca adalah status Link pembungkusnya.
// Garisnya selalu ada dan hanya dibuat tembus pandang, jadi tombol tidak
// bergeser saat penanda muncul.
function PenandaMembuka() {
  const { pending } = useLinkStatus();
  return (
    <span
      aria-hidden="true"
      className={`absolute bottom-0 left-1/2 h-1 w-8 -translate-x-1/2 rounded-full bg-teal-tengah ${pending ? "animate-pulse" : "opacity-0"}`}
    />
  );
}

export default function NavBawah() {
  const alamat = usePathname();
  if (!adalahHalamanAplikasi(alamat)) return null;

  return (
    <nav
      aria-label="Navigasi utama"
      className="sticky bottom-3 z-20 mb-3 mt-2 rounded-hero bg-white shadow-[0_4px_24px_rgb(4_47_52/0.14)]"
    >
      <ul
        className="grid items-end px-2 pb-1.5 pt-1.5"
        style={{
          gridTemplateColumns: `repeat(${ITEM_NAV.length}, minmax(0, 1fr))`,
        }}
      >
        {ITEM_NAV.map((item) => {
          const aktif = item.aktifJika(alamat);
          if (item.utama) {
            return (
              <li key={item.id}>
                <Link
                  href={item.href}
                  className="relative flex min-h-14 w-full flex-col items-center justify-end gap-0.5 rounded-tombol px-1 text-[11px] font-extrabold text-teal-gelap"
                >
                  <span
                    aria-hidden="true"
                    className="-mt-7 grid h-14 w-14 place-items-center rounded-full bg-kuning text-teal-gelap shadow-lg shadow-teal-gelap/25 ring-4 ring-white"
                  >
                    {item.ikon}
                  </span>
                  <span>{item.label}</span>
                  <PenandaMembuka />
                </Link>
              </li>
            );
          }
          return (
            <li key={item.id}>
              <Link
                href={item.href}
                aria-current={aktif ? "page" : undefined}
                className={`relative flex min-h-14 w-full flex-col items-center justify-center gap-0.5 rounded-tombol px-1 text-[11px] font-semibold ${aktif ? "text-teal-gelap" : "text-teks-sekunder"}`}
              >
                {/* Tab aktif ditandai dua cara: latar mint di ikon DAN tulisan tebal. */}
                <span
                  className={`grid h-7 w-12 place-items-center rounded-full ${aktif ? "bg-mint" : ""}`}
                >
                  {item.ikon}
                </span>
                <span className={aktif ? "font-extrabold" : ""}>
                  {item.label}
                </span>
                <PenandaMembuka />
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
