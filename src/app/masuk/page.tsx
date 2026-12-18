import type { Metadata } from "next";
import AuthForm from "@/components/AuthForm";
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
      <h1 className="text-2xl font-bold">Masuk</h1>
      <p className="mb-6 mt-1 text-sm text-slate-600">
        Masuk dengan email dan kata sandi Anda.
      </p>
      <AuthForm mode="masuk" action={masuk} galatAwal={galatAwal} />
    </section>
  );
}
