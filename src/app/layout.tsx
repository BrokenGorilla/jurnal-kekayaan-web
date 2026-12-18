import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import Header from "@/components/Header";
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
// Header ditaruh di sini supaya otomatis tampil di setiap halaman.
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id" className={`${jakarta.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <Header />
        {/* Lebar isi maksimal 480px (max-w-isi), rata tengah di layar lebar. */}
        <main className="mx-auto w-full max-w-isi flex-1 px-4 pb-6 pt-2">
          {children}
        </main>
      </body>
    </html>
  );
}
