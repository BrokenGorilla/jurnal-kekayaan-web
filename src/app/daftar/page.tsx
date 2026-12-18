import type { Metadata } from "next";
import AuthForm from "@/components/AuthForm";
import { daftar } from "@/app/auth/actions";

export const metadata: Metadata = { title: "Daftar | Jurnal Kekayaan" };

export default function HalamanDaftar() {
  return (
    <section>
      <h1 className="text-2xl font-bold">Daftar</h1>
      <p className="mb-6 mt-1 text-sm text-slate-600">
        Buat akun baru dengan email dan kata sandi.
      </p>
      <AuthForm mode="daftar" action={daftar} />
    </section>
  );
}
