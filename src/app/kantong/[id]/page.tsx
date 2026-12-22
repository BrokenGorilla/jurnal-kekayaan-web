import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import CincinPersen from "@/components/CincinPersen";
import DaftarTransaksi, {
  type DataTransaksiLembar,
} from "@/components/DaftarTransaksi";
import IkonKantong from "@/components/IkonKantong";
import KelolaKantong from "@/components/KelolaKantong";
import LajuGrafik from "@/components/LajuGrafik";
import PesanGalat from "@/components/PesanGalat";
import RincianKantong from "@/components/RincianKantong";
import { kelasKartu, kelasJudulBagian } from "@/components/gaya";
import { adalahUuid } from "@/lib/aksi";
import {
  hitungStatus,
  persenTerpakai,
  ringkasPeringatan,
  type Status,
} from "@/lib/anggaran";
import {
  angkaDetail,
  KATA_STATUS_DETAIL,
  susunLaju,
} from "@/lib/detail-kantong";
import { formatRupiah } from "@/lib/format";
import { akhirBulan, awalBulan, type BarisHarian } from "@/lib/laporan";
import { buatPenulisPencatat } from "@/lib/pencatat";
import { ambilRt, muatKonteks } from "@/lib/rumah-tangga";
import { susunDataKantong } from "@/lib/tampilan";
import { hariIniWib } from "@/lib/waktu";

export const metadata: Metadata = { title: "Detail kantong | Jurnal Kekayaan" };

// Berapa transaksi terbaru yang ditampilkan di halaman ini.
const MAKS_TAMPIL = 15;

type BarisKantong = {
  id: string;
  nama: string;
  ikon: string | null;
  limit_bulanan: number;
  limit_harian: number | null;
  limit_mingguan: number | null;
  variabel: boolean;
};

type BarisTransaksiDb = {
  id: string;
  kantong_id: string;
  jumlah: number;
  catatan: string | null;
  tanggal: string;
  dicatat_oleh: string | null;
  dibuat_pada: string;
};

const GAYA_LENCANA: Record<Status, string> = {
  aman: "bg-mint text-teal-gelap",
  dekat: "bg-kuning text-teal-gelap",
  lewat: "bg-coral text-teal-gelap",
};

// Halaman detail SATU kantong: cincin sisa bulan ini, grafik Laju, tiga angka
// ringkas, dan transaksi terbaru kantong itu. Semua data dibaca dengan RLS
// (hanya kantong rumah tangga Anda); angka limit/status memakai aturan yang
// sama dengan Beranda dan halaman Kantong (src/lib/anggaran.ts).
export default async function DetailKantong({
  params,
  searchParams,
}: PageProps<"/kantong/[id]">) {
  const { id } = await params;
  const { supabase, user, aktif, galat } = await muatKonteks(
    ambilRt(await searchParams),
  );

  if (galat) {
    return (
      <section className="space-y-4">
        <h1 className="text-2xl font-extrabold">Kantong</h1>
        <PesanGalat>{galat}</PesanGalat>
      </section>
    );
  }
  if (!aktif) redirect("/mulai");

  const kembali = `/kantong?rt=${aktif.id}`;
  const hariIni = hariIniWib();

  const [kantongHasil, semuaHasil, ringkasanHasil, laporanHasil, transaksiHasil, pencatatHasil] =
    await Promise.all([
      adalahUuid(id)
        ? supabase
            .from("kantong")
            .select("id, nama, ikon, limit_bulanan, limit_harian, limit_mingguan, variabel")
            .eq("id", id)
            .eq("rumah_tangga_id", aktif.id)
            .limit(1)
        : Promise.resolve({ data: [], error: null }),
      supabase
        .from("kantong")
        .select("id, nama, ikon, limit_bulanan")
        .eq("rumah_tangga_id", aktif.id)
        .order("urutan", { ascending: true })
        .order("dibuat_pada", { ascending: true }),
      supabase.rpc("ringkasan_kantong", { p_rumah_tangga_id: aktif.id }),
      supabase.rpc("laporan_harian", {
        p_rumah_tangga_id: aktif.id,
        p_dari: awalBulan(hariIni),
        p_sampai: akhirBulan(hariIni),
      }),
      supabase
        .from("transaksi")
        .select("id, kantong_id, jumlah, catatan, tanggal, dicatat_oleh, dibuat_pada")
        .eq("rumah_tangga_id", aktif.id)
        .eq("kantong_id", adalahUuid(id) ? id : "00000000-0000-4000-8000-000000000000")
        .order("tanggal", { ascending: false })
        .order("dibuat_pada", { ascending: false })
        .limit(1000),
      supabase.rpc("daftar_pencatat", { p_rumah_tangga_id: aktif.id }),
    ]);

  const k = ((kantongHasil.data ?? []) as BarisKantong[])[0];

  if (kantongHasil.error || !k) {
    return (
      <section className="space-y-4">
        <h1 className="text-2xl font-extrabold">Kantong</h1>
        {kantongHasil.error ? (
          <PesanGalat>Kantong gagal dimuat. Coba muat ulang halaman.</PesanGalat>
        ) : (
          <div className={kelasKartu + " space-y-3 p-5 text-center"}>
            <p className="font-bold">Kantong tidak ditemukan</p>
            <p className="text-sm text-teks-sekunder">
              Mungkin sudah dihapus, atau bukan milik rumah tangga ini.
            </p>
          </div>
        )}
        <Link
          href={kembali}
          className="flex min-h-12 items-center justify-center rounded-tombol bg-white px-4 font-semibold text-tinta shadow-sm shadow-teal-gelap/5"
        >
          Kembali ke daftar kantong
        </Link>
      </section>
    );
  }

  // ---- Angka bulan ini -------------------------------------------------
  const ringkasan = (ringkasanHasil.data ?? []) as {
    kantong_id: string;
    terpakai_harian: number;
    terpakai_mingguan: number;
    terpakai_bulanan: number;
  }[];
  const adaRingkasan = !ringkasanHasil.error && ringkasan.length > 0;
  const data = susunDataKantong([k], ringkasan.filter((r) => r.kantong_id === k.id))[0];
  const bulanan = data.periode[data.periode.length - 1];
  const persenBulan = persenTerpakai(bulanan.terpakai, bulanan.limit);
  const peringatan = ringkasPeringatan(data.periode);
  const statusBulan = hitungStatus(bulanan.terpakai, bulanan.limit);
  const angka = angkaDetail(hariIni, bulanan.terpakai, bulanan.limit);

  // ---- Grafik Laju -----------------------------------------------------
  const barisBulan = ((laporanHasil.data ?? []) as BarisHarian[]).map((b) => ({
    ...b,
    jumlah: Number(b.jumlah),
  }));
  const adaLaporan = !laporanHasil.error;
  const laju = susunLaju(
    hariIni,
    k.limit_bulanan,
    barisBulan.filter((b) => b.kantong_id === k.id),
  );

  // ---- Transaksi -------------------------------------------------------
  const tulisPencatat = buatPenulisPencatat(
    (pencatatHasil.data ?? []) as { id_pengguna: string; nama: string }[],
    user.id,
  );
  const semuaTransaksi = (transaksiHasil.data ?? []) as BarisTransaksiDb[];
  const transaksi: DataTransaksiLembar[] = semuaTransaksi.slice(0, MAKS_TAMPIL).map((t) => ({
    id: t.id,
    kantong_id: t.kantong_id,
    jumlah: t.jumlah,
    catatan: t.catatan,
    tanggal: t.tanggal,
    dibuat_pada: t.dibuat_pada,
    pencatat: tulisPencatat(t.dicatat_oleh),
  }));
  // Jumlah transaksi kantong ini (untuk peringatan sebelum menghapus).
  // Satu rumah tangga paling banyak 1.000 transaksi (batas di database), sama
  // dengan batas baris bawaan Supabase, jadi hitungan ini tidak terpotong.
  const jumlahTransaksi = transaksiHasil.error ? null : semuaTransaksi.length;

  const daftarKantong = (semuaHasil.data ?? []) as {
    id: string;
    nama: string;
    ikon: string | null;
    limit_bulanan: number;
  }[];

  const pemicu =
    k.variabel && peringatan.pemicu.length > 0
      ? ` (${peringatan.pemicu.join(", ")})`
      : "";
  const lewat = angka.sisa < 0;

  return (
    <section className="space-y-4">
      {/* 1. Header */}
      <div className="flex items-center gap-3">
        <Link
          href={kembali}
          aria-label="Kembali ke daftar kantong"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white text-tinta shadow-sm shadow-teal-gelap/5"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            width="20"
            height="20"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </Link>
        <span
          aria-hidden="true"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-ikon bg-mint text-teal-gelap"
        >
          <IkonKantong nama={k.nama} ikon={k.ikon} />
        </span>
        <h1 className="min-w-0 flex-1 break-words text-xl font-extrabold leading-tight">
          {k.nama}
        </h1>
        <KelolaKantong
          rumahTanggaId={aktif.id}
          kantong={{
            id: k.id,
            nama: k.nama,
            ikon: k.ikon,
            limit_bulanan: k.limit_bulanan,
            variabel: k.variabel,
          }}
          jumlahTransaksi={jumlahTransaksi}
        />
      </div>

      {!adaRingkasan && (
        <PesanGalat>
          Pemakaian kantong gagal dimuat, jadi hanya limit yang tampil. Pastikan
          migrasi database terbaru sudah dijalankan (lihat README), lalu muat
          ulang halaman.
        </PesanGalat>
      )}

      {/* 2. Cincin besar + status */}
      {adaRingkasan && (
        <div className="flex flex-col items-center rounded-hero bg-white p-5 shadow-sm shadow-teal-gelap/5">
          <CincinPersen
            persen={persenBulan}
            status={statusBulan}
            ukuran={168}
            tebal={16}
          >
            <div className="w-[130px] text-center">
              <p className="text-xs font-semibold text-teks-sekunder">
                {lewat ? "Lewat" : "Sisa"}
              </p>
              <p className="break-words text-[22px] font-extrabold leading-tight text-tinta">
                {formatRupiah(Math.abs(angka.sisa))}
              </p>
              <p className="mt-0.5 text-[11px] leading-tight text-teks-sekunder">
                dari limit {formatRupiah(bulanan.limit)}
              </p>
            </div>
          </CincinPersen>
          <p
            className={`mt-4 rounded-full px-4 py-1.5 text-sm font-bold ${GAYA_LENCANA[peringatan.status]}`}
          >
            {KATA_STATUS_DETAIL[peringatan.status]}
            {pemicu.toLowerCase()} · {persenBulan}% terpakai
          </p>
          {statusBulan !== peringatan.status && (
            <p className="mt-2 text-center text-xs text-teks-sekunder">
              Persen dan cincin menghitung bulan ini; tulisan status mengikuti
              periode terparah (lihat “Per periode” di bawah).
            </p>
          )}
        </div>
      )}

      {/* Kantong variabel: harian dan mingguan juga punya limit sendiri. */}
      {adaRingkasan && data.periode.length > 1 && (
        <div className={kelasKartu + " p-4"}>
          <h2 className={kelasJudulBagian + " mb-3"}>Per periode</h2>
          <RincianKantong kantong={data} />
        </div>
      )}

      {/* 3. Laju */}
      <div className={kelasKartu + " p-4"}>
        <h2 className={kelasJudulBagian}>Laju bulan ini</h2>
        {adaLaporan ? (
          <div className="mt-3">
            <LajuGrafik laju={laju} limit={k.limit_bulanan} hariIni={hariIni} />
          </div>
        ) : (
          <div className="mt-3">
            <PesanGalat>
              Grafik gagal dimuat. Pastikan migrasi database terbaru (migrasi 9)
              sudah dijalankan, lalu muat ulang halaman.
            </PesanGalat>
          </div>
        )}
      </div>

      {/* 4. Tiga kartu kecil */}
      {adaRingkasan && (
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-kartu bg-white p-3 shadow-sm shadow-teal-gelap/5">
            <p className="text-[11px] font-semibold leading-tight text-teks-sekunder">
              Rata-rata per hari
            </p>
            <p className="mt-1.5 break-words text-[13px] font-extrabold leading-tight text-tinta">
              {formatRupiah(angka.rataPerHari)}
            </p>
          </div>
          <div className="rounded-kartu bg-white p-3 shadow-sm shadow-teal-gelap/5">
            <p className="text-[11px] font-semibold leading-tight text-teks-sekunder">
              Transaksi bulan ini
            </p>
            <p className="mt-1.5 text-[13px] font-extrabold leading-tight text-tinta">
              {adaLaporan ? laju.banyakTransaksi : "-"}
            </p>
          </div>
          <div className="rounded-kartu bg-white p-3 shadow-sm shadow-teal-gelap/5">
            {angka.amanPerHari !== null ? (
              <>
                <p className="text-[11px] font-semibold leading-tight text-teks-sekunder">
                  Aman per hari
                </p>
                <p className="mt-1.5 break-words text-[13px] font-extrabold leading-tight text-tinta">
                  {formatRupiah(angka.amanPerHari)}
                </p>
              </>
            ) : (
              <>
                <p className="text-[11px] font-semibold leading-tight text-teks-sekunder">
                  {lewat ? "Lewat dari limit" : "Sisa limit"}
                </p>
                <p
                  className={`mt-1.5 break-words text-[13px] font-extrabold leading-tight ${lewat ? "text-teks-coral" : "text-tinta"}`}
                >
                  {formatRupiah(Math.abs(angka.sisa))}
                </p>
              </>
            )}
          </div>
        </div>
      )}

      {/* 5. Transaksi kantong ini */}
      <div className="space-y-2">
        <h2 className={kelasJudulBagian}>Transaksi terbaru</h2>
        {transaksiHasil.error ? (
          <PesanGalat>Transaksi gagal dimuat. Coba muat ulang halaman.</PesanGalat>
        ) : (
          <>
            <DaftarTransaksi
              transaksi={transaksi}
              kantong={daftarKantong}
              rumahTanggaId={aktif.id}
              hariIni={hariIni}
              pemakaianLokal={
                adaLaporan ? { baris: barisBulan, dataMulai: awalBulan(hariIni) } : undefined
              }
              kosong="Belum ada transaksi di kantong ini."
              namaDaftar={`Transaksi ${k.nama}`}
            />
            {semuaTransaksi.length > MAKS_TAMPIL && (
              <p className="text-xs text-teks-sekunder">
                Menampilkan {MAKS_TAMPIL} transaksi terbaru dari{" "}
                {semuaTransaksi.length}. Yang lebih lama ada di{" "}
                <Link
                  href={`/laporan?rt=${aktif.id}`}
                  className="font-semibold text-teal-tengah underline"
                >
                  Laporan
                </Link>
                .
              </p>
            )}
          </>
        )}
      </div>
    </section>
  );
}
