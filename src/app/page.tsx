import Link from "next/link";
import { redirect } from "next/navigation";
import { keluar } from "@/app/auth/actions";
import { pakaiContohKantong } from "@/app/kantong/actions";
import FormAksi from "@/components/FormAksi";
import PesanGalat from "@/components/PesanGalat";
import { kelasKartu, kelasTautanTombol, kelasTombol } from "@/components/gaya";
import { formatRupiah } from "@/lib/format";
import { MAKS_ANGGOTA } from "@/lib/konstanta";
import { ambilRt, muatKonteks } from "@/lib/rumah-tangga";

type Kantong = {
  id: string;
  nama: string;
  limit_bulanan: number;
  limit_harian: number | null;
  limit_mingguan: number | null;
  variabel: boolean;
};

// Beranda (hanya untuk yang sudah login): daftar kantong beserta limitnya.
// Transaksi dan dashboard dikerjakan di Tahap 3.
export default async function Beranda({ searchParams }: PageProps<"/">) {
  const konteks = await muatKonteks(ambilRt(await searchParams));
  const { supabase, user, daftar, aktif, galat } = konteks;

  if (galat) {
    return (
      <section className="space-y-4">
        <h1 className="text-2xl font-bold">Beranda</h1>
        <PesanGalat>{galat}</PesanGalat>
      </section>
    );
  }
  // Belum punya rumah tangga: arahkan ke pilihan "buat baru / gabung".
  if (!aktif) redirect("/mulai");

  const [kantongHasil, anggotaHasil] = await Promise.all([
    supabase
      .from("kantong")
      .select("id, nama, limit_bulanan, limit_harian, limit_mingguan, variabel")
      .eq("rumah_tangga_id", aktif.id)
      .order("urutan", { ascending: true })
      .order("dibuat_pada", { ascending: true }),
    supabase
      .from("anggota_rumah_tangga")
      .select("user_id", { count: "exact", head: true })
      .eq("rumah_tangga_id", aktif.id),
  ]);

  const kantong = (kantongHasil.data ?? []) as Kantong[];
  const jumlahAnggota = anggotaHasil.count ?? 1;
  const totalBulanan = kantong.reduce((jumlah, k) => jumlah + k.limit_bulanan, 0);
  const adaGalatBaca = Boolean(kantongHasil.error);

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{aktif.nama}</h1>
        <p className="mt-1 text-sm text-slate-600">
          {jumlahAnggota} dari {MAKS_ANGGOTA} anggota · Masuk sebagai{" "}
          <span className="break-all font-medium text-slate-900">
            {user.email}
          </span>
        </p>
      </div>

      {/* Pindah rumah tangga: hanya tampil kalau punya lebih dari satu. */}
      {daftar.length > 1 && (
        <nav aria-label="Pilih rumah tangga" className="flex flex-wrap gap-2">
          {daftar.map((d) => (
            <Link
              key={d.id}
              href={`/?rt=${d.id}`}
              aria-current={d.id === aktif.id ? "page" : undefined}
              className={
                "rounded-full border px-3 py-1.5 text-sm " +
                (d.id === aktif.id
                  ? "border-emerald-600 bg-emerald-600 font-semibold text-white"
                  : "border-slate-300 bg-white text-slate-700")
              }
            >
              {d.nama}
            </Link>
          ))}
        </nav>
      )}

      {adaGalatBaca && (
        <PesanGalat>Daftar kantong gagal dimuat. Coba muat ulang halaman.</PesanGalat>
      )}

      {!adaGalatBaca && kantong.length === 0 && (
        <div className={kelasKartu + " space-y-3 text-center"}>
          <p className="font-semibold">Belum ada kantong</p>
          <p className="text-sm text-slate-600">
            Mulai cepat dengan 9 kantong contoh (asumsi gaji UMP Jakarta
            Rp5.730.000 per bulan). Semuanya bisa diubah, dihapus, dan
            ditambah.
          </p>
          <FormAksi
            action={pakaiContohKantong}
            tombol="Pakai contoh kantong"
            hidden={{ rt: aktif.id }}
          />
          <p className="text-xs text-slate-500">
            Atau tambah sendiri lewat “Kelola kantong” di bawah.
          </p>
        </div>
      )}

      {kantong.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-lg font-semibold">Kantong</h2>
            <p className="text-sm text-slate-600">
              Total limit bulanan{" "}
              <span className="font-semibold text-slate-900">
                {formatRupiah(totalBulanan)}
              </span>
            </p>
          </div>
          <ul className="space-y-3">
            {kantong.map((k) => (
              <li key={k.id} className={kelasKartu}>
                <div className="flex items-start justify-between gap-3">
                  <p className="font-semibold">{k.nama}</p>
                  <p className="shrink-0 text-right font-semibold text-emerald-700">
                    {formatRupiah(k.limit_bulanan)}
                    <span className="block text-[11px] font-normal text-slate-500">
                      per bulan
                    </span>
                  </p>
                </div>
                {k.variabel && k.limit_harian !== null && k.limit_mingguan !== null && (
                  <dl className="mt-2 flex gap-4 border-t border-slate-100 pt-2 text-sm text-slate-600">
                    <div>
                      <dt className="text-[11px] uppercase tracking-wide text-slate-500">
                        Harian
                      </dt>
                      <dd className="font-medium text-slate-800">
                        {formatRupiah(k.limit_harian)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] uppercase tracking-wide text-slate-500">
                        Mingguan
                      </dt>
                      <dd className="font-medium text-slate-800">
                        {formatRupiah(k.limit_mingguan)}
                      </dd>
                    </div>
                  </dl>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="space-y-3">
        <Link href={`/kantong?rt=${aktif.id}`} className={kelasTautanTombol}>
          Kelola kantong
        </Link>
        {aktif.peran === "pembuat" && (
          <Link href={`/undang?rt=${aktif.id}`} className={kelasTautanTombol}>
            Undang anggota
          </Link>
        )}
        <Link href="/mulai" className={kelasTautanTombol}>
          Buat / gabung rumah tangga lain
        </Link>
      </div>

      <form action={keluar}>
        <button type="submit" className={kelasTombol.sekunder}>
          Keluar
        </button>
      </form>
    </section>
  );
}
