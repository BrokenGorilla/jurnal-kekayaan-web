import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import KartuPantau from "@/components/KartuPantau";
import PesanGalat from "@/components/PesanGalat";
import { kelasKartu } from "@/components/gaya";
import { hitungStatus, lebarBilah, persenTerpakai } from "@/lib/anggaran";
import { formatBulan, formatRupiah } from "@/lib/format";
import { CATATAN_ANGKA_KANTONG, teksPribadiLain } from "@/lib/pribadi";
import { ambilRt, muatKonteks } from "@/lib/rumah-tangga";
import { susunDataKantong, TEKS_STATUS } from "@/lib/tampilan";

export const metadata: Metadata = { title: "Kantong | Jurnal Kekayaan" };

// Layar PEMANTAU: pemakaian semua kantong sekilas. Mengubah, menambah, dan
// menghapus kantong tetap di halaman Kelola kantong (/kantong/kelola).
//
// Data yang dibaca sama persis dengan Beranda (daftar kantong dan fungsi
// ringkasan_kantong); tidak ada query baru.

type Kantong = {
  id: string;
  nama: string;
  limit_bulanan: number;
  limit_harian: number | null;
  limit_mingguan: number | null;
  variabel: boolean;
};

type Ringkasan = {
  kantong_id: string;
  hari_ini: string;
  awal_minggu: string;
  awal_bulan: string;
  terpakai_harian: number;
  terpakai_mingguan: number;
  terpakai_bulanan: number;
};

// Pil filter. "Harian" = kantong variabel (yang punya limit harian).
type Filter = "semua" | "harian" | "lainnya";
const PILIHAN_FILTER: { nilai: Filter; label: string; nama: string }[] = [
  { nilai: "semua", label: "Semua", nama: "Semua kantong" },
  { nilai: "harian", label: "Harian", nama: "Harian (kantong variabel)" },
  { nilai: "lainnya", label: "Lainnya", nama: "Lainnya (bukan variabel)" },
];

function bacaFilter(nilai: unknown): Filter {
  const f = Array.isArray(nilai) ? nilai[0] : nilai;
  return f === "harian" || f === "lainnya" ? f : "semua";
}

const WARNA_STATUS_GELAP = {
  aman: "text-mint",
  dekat: "text-kuning",
  lewat: "text-coral",
} as const;

export default async function HalamanKantong({
  searchParams,
}: PageProps<"/kantong">) {
  const parameter = await searchParams;
  const { supabase, aktif, galat } = await muatKonteks(ambilRt(parameter));
  const filter = bacaFilter(parameter.f);

  if (galat) {
    return (
      <section className="space-y-4">
        <h1 className="text-2xl font-extrabold">Kantong</h1>
        <PesanGalat>{galat}</PesanGalat>
      </section>
    );
  }
  if (!aktif) redirect("/mulai");

  const [kantongHasil, ringkasanHasil, lainHasil] = await Promise.all([
    supabase
      .from("kantong")
      .select("id, nama, limit_bulanan, limit_harian, limit_mingguan, variabel")
      .eq("rumah_tangga_id", aktif.id)
      .order("urutan", { ascending: true })
      .order("dibuat_pada", { ascending: true }),
    supabase.rpc("ringkasan_kantong", { p_rumah_tangga_id: aktif.id }),
    // Pengeluaran pribadi anggota lain (hanya angka): ikut ke TOTAL saja.
    supabase.rpc("ringkasan_pribadi_lain", { p_rumah_tangga_id: aktif.id }),
  ]);

  const kantong = (kantongHasil.data ?? []) as Kantong[];
  const ringkasan = (ringkasanHasil.data ?? []) as Ringkasan[];
  const adaRingkasan = !ringkasanHasil.error && ringkasan.length > 0;

  const totalLimit = kantong.reduce((jumlah, k) => jumlah + k.limit_bulanan, 0);
  const lainBulanan = Number(
    ((lainHasil.data ?? []) as { terpakai_bulanan: number }[])[0]
      ?.terpakai_bulanan ?? 0,
  );
  const totalTerpakai =
    ringkasan.reduce((jumlah, r) => jumlah + r.terpakai_bulanan, 0) + lainBulanan;
  const persenTotal = persenTerpakai(totalTerpakai, totalLimit);
  const statusTotal = hitungStatus(totalTerpakai, totalLimit);

  const semua = susunDataKantong(kantong, ringkasan);
  const tampil = semua.filter((k) =>
    filter === "harian" ? k.variabel : filter === "lainnya" ? !k.variabel : true,
  );
  const tautanKelola = `/kantong/kelola?rt=${aktif.id}`;

  return (
    <section className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold">Kantong</h1>
        <Link
          href={tautanKelola}
          className="flex min-h-11 items-center rounded-tombol bg-white px-5 text-sm font-bold text-teal-tengah shadow-sm shadow-teal-gelap/5"
        >
          Kelola
        </Link>
      </div>

      {kantongHasil.error && (
        <PesanGalat>Daftar kantong gagal dimuat. Coba muat ulang halaman.</PesanGalat>
      )}

      {!kantongHasil.error && kantong.length === 0 && (
        <div className={kelasKartu + " space-y-3 p-5 text-center"}>
          <p className="font-bold">Belum ada kantong</p>
          <p className="text-sm text-teks-sekunder">
            Tambah kantong lewat tombol Kelola, atau pakai 9 kantong contoh di
            sana.
          </p>
        </div>
      )}

      {kantong.length > 0 && (
        <>
          {/* Kartu gelap ringkasan: total terpakai vs total limit bulanan. */}
          <section
            aria-label="Ringkasan bulan ini"
            className="rounded-hero bg-teal-gelap p-4 text-white"
          >
            {adaRingkasan ? (
              <>
                <p className="text-xs font-semibold text-mint">
                  Terpakai bulan {formatBulan(ringkasan[0].awal_bulan)}
                </p>
                <p className="mt-1 text-3xl font-bold leading-tight tracking-tight">
                  {formatRupiah(totalTerpakai)}
                </p>
                <p className="text-sm text-white">
                  dari limit {formatRupiah(totalLimit)}
                </p>
                <div
                  role="progressbar"
                  aria-label="Total terpakai bulan ini"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.min(100, persenTotal)}
                  aria-valuetext={`${persenTotal}% dari limit`}
                  className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-white/20"
                >
                  <div
                    className="h-full rounded-full bg-mint"
                    style={{ width: `${lebarBilah(totalTerpakai, totalLimit)}%` }}
                  />
                </div>
                <div className="mt-2 flex items-baseline justify-between gap-2 text-sm">
                  <span className="font-bold">{persenTotal}% terpakai</span>
                  <span
                    className={`font-bold ${WARNA_STATUS_GELAP[statusTotal]}`}
                  >
                    {TEKS_STATUS[statusTotal]}
                  </span>
                </div>
                {lainBulanan > 0 && (
                  <p className="mt-2 text-xs text-white">
                    {teksPribadiLain(formatRupiah(lainBulanan))}.
                  </p>
                )}
              </>
            ) : (
              <>
                <p className="text-xs font-semibold text-mint">
                  Total limit bulanan
                </p>
                <p className="mt-1 text-3xl font-bold leading-tight tracking-tight">
                  {formatRupiah(totalLimit)}
                </p>
              </>
            )}
          </section>

          {!adaRingkasan && (
            <PesanGalat>
              Pemakaian kantong gagal dimuat, jadi hanya limit yang tampil. Pastikan
              migrasi database terbaru sudah dijalankan (lihat README), lalu muat
              ulang halaman.
            </PesanGalat>
          )}

          <p className="text-xs text-teks-sekunder">{CATATAN_ANGKA_KANTONG}</p>

          {/* Pil filter: tautan biasa (?f=...), jadi tidak butuh JavaScript. */}
          <nav aria-label="Saring kantong" className="flex flex-wrap gap-2">
            {PILIHAN_FILTER.map((p) => {
              const aktifFilter = p.nilai === filter;
              return (
                <Link
                  key={p.nilai}
                  href={
                    p.nilai === "semua"
                      ? `/kantong?rt=${aktif.id}`
                      : `/kantong?rt=${aktif.id}&f=${p.nilai}`
                  }
                  aria-label={p.nama}
                  aria-current={aktifFilter ? "true" : undefined}
                  className={`flex min-h-11 items-center rounded-full px-5 text-sm font-bold ${
                    aktifFilter
                      ? "bg-teal-gelap text-white"
                      : "bg-white text-tinta shadow-sm shadow-teal-gelap/5"
                  }`}
                >
                  {p.label}
                </Link>
              );
            })}
          </nav>

          {tampil.length === 0 ? (
            <p className="text-sm text-teks-sekunder">
              {filter === "harian"
                ? "Belum ada kantong variabel (harian)."
                : "Belum ada kantong lainnya."}
            </p>
          ) : (
            // auto-rows-fr: semua baris grid sama tinggi, tidak ada lubang.
            <ul className="grid auto-rows-fr grid-cols-2 gap-3">
              {adaRingkasan
                ? tampil.map((k) => <KartuPantau key={k.id} kantong={k} />)
                : tampil.map((k) => {
                    const asli = kantong.find((x) => x.id === k.id);
                    return (
                      <li key={k.id} className={kelasKartu + " p-3.5"}>
                        <p className="break-words text-[15px] font-bold leading-snug">
                          {k.nama}
                        </p>
                        <p className="mt-2 text-sm font-bold text-teal-tengah">
                          {formatRupiah(asli?.limit_bulanan ?? 0)}
                        </p>
                        <p className="text-xs text-teks-sekunder">per bulan</p>
                      </li>
                    );
                  })}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
