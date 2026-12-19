import type { Metadata } from "next";
import AuthForm from "@/components/AuthForm";
import { kelasKartu } from "@/components/gaya";
import { daftar } from "@/app/auth/actions";

export const metadata: Metadata = { title: "Daftar | Jurnal Kekayaan" };

export default function HalamanDaftar() {
  return (
    <section>
      <h1 className="text-2xl font-extrabold">Daftar</h1>
      <p className="mb-5 mt-1 text-sm text-teks-sekunder">
        Buat akun baru dengan email dan kata sandi.
      </p>
      <div className={kelasKartu + " p-5"}>
        <AuthForm mode="daftar" action={daftar} />
      </div>
    </section>
  );
}
