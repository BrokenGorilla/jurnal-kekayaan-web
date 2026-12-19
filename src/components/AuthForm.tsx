"use client";

// Formulir bersama untuk halaman Masuk dan Daftar.
// "use client" = komponen ini berjalan di browser agar bisa menampilkan
// pesan galat dan status "Memproses..." tanpa memuat ulang halaman.

import Link from "next/link";
import { useActionState } from "react";
import type { FormState } from "@/app/auth/actions";
import { kelasInput, kelasPesan, kelasTombol } from "@/components/gaya";

type Props = {
  mode: "masuk" | "daftar";
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  // Pesan awal (misalnya jika tautan email gagal) dari alamat halaman.
  galatAwal?: string;
};

export default function AuthForm({ mode, action, galatAwal }: Props) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    action,
    {},
  );
  const adalahDaftar = mode === "daftar";
  const galat = state.galat ?? galatAwal;

  return (
    <form action={formAction} className="space-y-4" noValidate>
      <div>
        <label htmlFor="email" className="mb-1.5 block text-sm font-semibold text-tinta">
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          required
          defaultValue={state.email}
          className={kelasInput}
        />
      </div>

      <div>
        <label htmlFor="password" className="mb-1.5 block text-sm font-semibold text-tinta">
          Kata sandi
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete={adalahDaftar ? "new-password" : "current-password"}
          required
          minLength={adalahDaftar ? 8 : undefined}
          className={kelasInput}
        />
        {adalahDaftar && (
          <p className="mt-1 text-xs text-teks-sekunder">Minimal 8 karakter.</p>
        )}
      </div>

      {adalahDaftar && (
        <div>
          <label htmlFor="ulangi" className="mb-1.5 block text-sm font-semibold text-tinta">
            Ulangi kata sandi
          </label>
          <input
            id="ulangi"
            name="ulangi"
            type="password"
            autoComplete="new-password"
            required
            className={kelasInput}
          />
        </div>
      )}

      {galat && (
        <p role="alert" className={kelasPesan.galat}>
          {galat}
        </p>
      )}
      {state.sukses && (
        <p role="status" className={kelasPesan.sukses}>
          {state.sukses}
        </p>
      )}

      <button type="submit" disabled={pending} className={kelasTombol.utama}>
        {pending ? "Memproses..." : adalahDaftar ? "Daftar" : "Masuk"}
      </button>

      <p className="text-center text-sm text-teks-sekunder">
        {adalahDaftar ? "Sudah punya akun? " : "Belum punya akun? "}
        <Link
          href={adalahDaftar ? "/masuk" : "/daftar"}
          className="inline-block py-3 font-semibold text-teal-tengah underline"
        >
          {adalahDaftar ? "Masuk" : "Daftar"}
        </Link>
      </p>
    </form>
  );
}
