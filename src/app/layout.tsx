import type { Metadata } from "next";
import { Geist } from "next/font/google";
import Header from "@/components/Header";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Jurnal Kekayaan",
  description: "Catat dan pantau kekayaan keluarga per kantong (data demo).",
};

// Layout = kerangka yang membungkus SEMUA halaman.
// Header ditaruh di sini supaya otomatis tampil di setiap halaman.
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id" className={`${geistSans.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <Header />
        {/* Lebar dibatasi ala layar ponsel (max-w-md), di desktop tampil di tengah. */}
        <main className="mx-auto w-full max-w-md flex-1 px-4 py-6">
          {children}
        </main>
      </body>
    </html>
  );
}
