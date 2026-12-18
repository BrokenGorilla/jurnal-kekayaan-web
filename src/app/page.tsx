import { redirect } from "next/navigation";
import { keluar } from "@/app/auth/actions";
import { createClient } from "@/lib/supabase/server";

// Halaman utama (hanya untuk yang sudah login).
export default async function Beranda() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Pemeriksaan kedua (selain di proxy): tanpa login, tidak boleh lihat isi halaman.
  if (!user) redirect("/masuk");

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Beranda</h1>
        <p className="mt-1 text-sm text-slate-600">
          Masuk sebagai{" "}
          <span className="break-all font-medium text-slate-900">
            {user.email}
          </span>
        </p>
      </div>

      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center">
        <p className="font-semibold">Dashboard kantong segera hadir</p>
        <p className="mt-1 text-sm text-slate-600">
          Di tahap berikutnya, di sini akan tampil saldo tiap kantong (data
          karangan, dalam Rupiah).
        </p>
      </div>

      <form action={keluar}>
        <button
          type="submit"
          className="h-12 w-full rounded-xl border border-slate-300 bg-white text-base font-semibold text-slate-700 active:bg-slate-100"
        >
          Keluar
        </button>
      </form>
    </section>
  );
}
