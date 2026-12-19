import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import Header from "@/components/Header";
import NavBawah from "@/components/NavBawah";
import "./globals.css";

// Huruf dimuat lewat next/font: file huruf diunduh saat build dan disajikan
// dari situs sendiri (tidak ada permintaan ke Google saat aplikasi dipakai).
const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Jurnal Kekayaan",
  description: "Catat dan pantau kekayaan keluarga per kantong (data demo).",
};

// Layout = kerangka yang membungkus SEMUA halaman.
// Header dan navigasi bawah ditaruh di sini supaya otomatis tampil di setiap
// halaman. Halaman, header, dan navigasi berbagi SATU pembungkus
// (mx-auto max-w-[480px] px-4), jadi lebar semuanya selalu sama: 390px di
// ponsel, dan tetap 480px rata tengah di layar lebar.
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id" className={`${jakarta.variable} h-full antialiased`}>
      <body className="min-h-full">
        <div className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col px-4">
          <Header />
          <main className="flex-1 pb-6 pt-2">{children}</main>
          <NavBawah />
        </div>
      </body>
    </html>
  );
}
