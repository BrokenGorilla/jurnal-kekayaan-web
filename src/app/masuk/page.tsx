import type { Metadata } from "next";
import AuthForm from "@/components/AuthForm";
import { kelasKartu } from "@/components/gaya";
import { masuk } from "@/app/auth/actions";

export const metadata: Metadata = { title: "Masuk | Jurnal Kekayaan" };

export default async function HalamanMasuk({
  searchParams,
}: PageProps<"/masuk">) {
  const { galat } = await searchParams;
  const galatAwal =
    galat === "tautan"
      ? "Tidak bisa masuk otomatis dari tautan email (tautan kedaluwarsa, atau dibuka di perangkat/browser lain). Jika email sudah dikonfirmasi, silakan masuk dengan email dan kata sandi Anda."
      : undefined;

  return (
    <section>
      <h1 className="text-2xl font-extrabold">Masuk</h1>
      <p className="mb-5 mt-1 text-sm text-teks-sekunder">
        Masuk dengan email dan kata sandi Anda.
      </p>
      <div className={kelasKartu + " p-5"}>
        <AuthForm mode="masuk" action={masuk} galatAwal={galatAwal} />
      </div>
    </section>
  );
}
