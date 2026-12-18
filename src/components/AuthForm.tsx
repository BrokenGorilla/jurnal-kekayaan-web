"use client";

// Formulir bersama untuk halaman Masuk dan Daftar.
// "use client" = komponen ini berjalan di browser agar bisa menampilkan
// pesan galat dan status "Memproses..." tanpa memuat ulang halaman.

import Link from "next/link";
import { useActionState } from "react";
import type { FormState } from "@/app/auth/actions";

type Props = {
  mode: "masuk" | "daftar";
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  // Pesan awal (misalnya jika tautan email gagal) dari alamat halaman.
  galatAwal?: string;
};

const kelasInput =
  "h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-base " +
  "outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-200";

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
        <label htmlFor="email" className="mb-1 block text-sm font-medium">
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
        <label htmlFor="password" className="mb-1 block text-sm font-medium">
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
          <p className="mt-1 text-xs text-slate-500">Minimal 8 karakter.</p>
        )}
      </div>

      {adalahDaftar && (
        <div>
          <label htmlFor="ulangi" className="mb-1 block text-sm font-medium">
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
        <p
          role="alert"
          className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {galat}
        </p>
      )}
      {state.sukses && (
        <p
          role="status"
          className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          {state.sukses}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="h-12 w-full rounded-xl bg-emerald-600 text-base font-semibold text-white active:bg-emerald-700 disabled:opacity-60"
      >
        {pending ? "Memproses..." : adalahDaftar ? "Daftar" : "Masuk"}
      </button>

      <p className="text-center text-sm text-slate-600">
        {adalahDaftar ? "Sudah punya akun? " : "Belum punya akun? "}
        <Link
          href={adalahDaftar ? "/masuk" : "/daftar"}
          className="font-semibold text-emerald-700 underline"
        >
          {adalahDaftar ? "Masuk" : "Daftar"}
        </Link>
      </p>
    </form>
  );
}
