// Navigasi bawah: tetap di dasar layar, 5 slot, tombol "+" kuning bulat di
// tengah. Dipasang di halaman yang sudah punya rumah tangga (Beranda,
// Kelola kantong, Undang anggota); halaman Masuk/Daftar/Mulai tidak memakainya.
//
// Pemetaan slot ke jalur yang SUDAH ada (tidak ada halaman baru):
//   1. Beranda  -> /
//   2. Kantong  -> /kantong   (halaman "Kelola kantong")
//   3. Catat    -> /#catat    (formulir Catat pengeluaran di Beranda)
//   4. Anggota  -> /undang    (halaman "Undang anggota")
//   5. Keluar   -> Server Action `keluar` (sama seperti tombol Keluar lama)

import Link from "next/link";
import { keluar } from "@/app/auth/actions";

export type SlotNav = "beranda" | "kantong" | "undang";

const KELAS_SLOT =
  "flex min-h-14 w-full flex-col items-center justify-center gap-0.5 " +
  "rounded-tombol px-1 text-[11px] font-semibold";

function Ikon({ children }: { children: React.ReactNode }) {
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

function Slot({
  href,
  aktif,
  label,
  children,
}: {
  href: string;
  aktif: boolean;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={aktif ? "page" : undefined}
      className={`${KELAS_SLOT} ${aktif ? "text-teal-gelap" : "text-teks-sekunder"}`}
    >
      {/* Slot aktif ditandai dua cara: latar mint di ikon DAN tulisan tebal. */}
      <span
        className={`grid h-7 w-12 place-items-center rounded-full ${aktif ? "bg-mint" : ""}`}
      >
        {children}
      </span>
      <span className={aktif ? "font-extrabold" : ""}>{label}</span>
    </Link>
  );
}

export default function NavBawah({
  rt,
  aktif,
}: {
  // Id rumah tangga yang sedang dibuka (untuk ?rt= di tautan).
  rt: string;
  aktif: SlotNav;
}) {
  return (
    <nav
      aria-label="Navigasi utama"
      className="fixed bottom-0 left-1/2 z-20 w-full max-w-isi -translate-x-1/2 rounded-t-hero bg-white shadow-[0_-6px_24px_rgb(4_47_52/0.10)]"
    >
      <div className="grid grid-cols-5 items-end px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1.5">
        <Slot href={`/?rt=${rt}`} aktif={aktif === "beranda"} label="Beranda">
          <Ikon>
            <path d="M3 11.5 12 4l9 7.5" />
            <path d="M5.5 10v9.5h13V10" />
          </Ikon>
        </Slot>

        <Slot href={`/kantong?rt=${rt}`} aktif={aktif === "kantong"} label="Kantong">
          <Ikon>
            <path d="M5 8h13.5a1.5 1.5 0 0 1 1.5 1.5V18a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18V7" />
            <path d="M5.5 8 16 4.5" />
            <circle cx="16" cy="13.75" r="1.2" />
          </Ikon>
        </Slot>

        {/* Tengah: tombol "+" kuning bulat, sedikit menonjol ke atas. */}
        <Link
          href={`/?rt=${rt}#catat`}
          className="flex min-h-14 w-full flex-col items-center justify-end gap-0.5 rounded-tombol px-1 text-[11px] font-extrabold text-teal-gelap"
        >
          <span
            aria-hidden="true"
            className="-mt-7 grid h-14 w-14 place-items-center rounded-full bg-kuning text-teal-gelap shadow-lg shadow-teal-gelap/25 ring-4 ring-white"
          >
            <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round">
              <path d="M12 5v14M5 12h14" />
            </svg>
          </span>
          <span>Catat</span>
        </Link>

        <Slot href={`/undang?rt=${rt}`} aktif={aktif === "undang"} label="Anggota">
          <Ikon>
            <circle cx="9" cy="8.5" r="3.2" />
            <path d="M3 19c.6-3.2 3-5 6-5s5.4 1.8 6 5" />
            <path d="M16.5 5.6a3 3 0 0 1 0 5.8M18 14.3c1.7.6 2.7 2.1 3 4.2" />
          </Ikon>
        </Slot>

        {/* Keluar memakai aksi server yang sama seperti sebelumnya. */}
        <form action={keluar}>
          <button
            type="submit"
            className={`${KELAS_SLOT} text-teks-sekunder`}
          >
            <span className="grid h-7 w-12 place-items-center">
              <Ikon>
                <path d="M10 4.5H6.5A1.5 1.5 0 0 0 5 6v12a1.5 1.5 0 0 0 1.5 1.5H10" />
                <path d="M14 8l4 4-4 4M18 12H9.5" />
              </Ikon>
            </span>
            <span>Keluar</span>
          </button>
        </form>
      </div>
    </nav>
  );
}
