import Link from "next/link";
import { redirect } from "next/navigation";
import type { DataTransaksiLembar } from "@/components/DaftarTransaksi";
import LaporanKlien from "@/components/LaporanKlien";
import PesanGalat from "@/components/PesanGalat";
import { kelasKartu, kelasTautanTombol } from "@/components/gaya";
import { rentangMuat, type BarisHarian, type KantongLaporan } from "@/lib/laporan";
import { buatPenulisPencatat } from "@/lib/pencatat";
import { ambilRt, muatKonteks } from "@/lib/rumah-tangga";
import { hariIniWib } from "@/lib/waktu";

type BarisTransaksiDb = {
  id: string;
  kantong_id: string;
  jumlah: number;
  catatan: string | null;
  tanggal: string;
  dicatat_oleh: string | null;
  dibuat_pada: string;
};

// Laporan: belanja per minggu dan per bulan. Server memuat data setahun
// berjalan SEKALI; berpindah minggu/bulan/tanggal terjadi di browser tanpa
// meminta data lagi (lihat LaporanKlien). Angka harian berasal dari fungsi
// database laporan_harian (migrasi 9), yang tunduk pada RLS.
export default async function Laporan({ searchParams }: PageProps<"/laporan">) {
  const { supabase, user, aktif, galat } = await muatKonteks(
    ambilRt(await searchParams),
  );

  if (galat) {
    return (
      <section className="space-y-4">
        <h1 className="text-2xl font-extrabold">Laporan</h1>
        <PesanGalat>{galat}</PesanGalat>
      </section>
    );
  }
  if (!aktif) redirect("/mulai");

  // "Hari ini" menurut Jakarta (WIB), bukan jam server (UTC).
  const hariIni = hariIniWib();
  const { dari, sampai } = rentangMuat(hariIni);

  const [kantongHasil, laporanHasil, transaksiHasil, pencatatHasil] =
    await Promise.all([
      supabase
        .from("kantong")
        .select("id, nama, ikon, limit_bulanan, limit_harian, variabel")
        .eq("rumah_tangga_id", aktif.id)
        .order("urutan", { ascending: true })
        .order("dibuat_pada", { ascending: true }),
      supabase.rpc("laporan_harian", {
        p_rumah_tangga_id: aktif.id,
        p_dari: dari,
        p_sampai: sampai,
      }),
      supabase
        .from("transaksi")
        .select("id, kantong_id, jumlah, catatan, tanggal, dicatat_oleh, dibuat_pada")
        .eq("rumah_tangga_id", aktif.id)
        .gte("tanggal", dari)
        .lte("tanggal", sampai)
        .order("tanggal", { ascending: false })
        .order("dibuat_pada", { ascending: false })
        .limit(1000),
      supabase.rpc("daftar_pencatat", { p_rumah_tangga_id: aktif.id }),
    ]);

  const kantong = (kantongHasil.data ?? []) as KantongLaporan[];
  const gagal = kantongHasil.error || laporanHasil.error || transaksiHasil.error;

  const tulisPencatat = buatPenulisPencatat(
    (pencatatHasil.data ?? []) as { id_pengguna: string; nama: string }[],
    user.id,
  );
  const transaksi: DataTransaksiLembar[] = (
    (transaksiHasil.data ?? []) as BarisTransaksiDb[]
  ).map((t) => ({
    id: t.id,
    kantong_id: t.kantong_id,
    jumlah: t.jumlah,
    catatan: t.catatan,
    tanggal: t.tanggal,
    dibuat_pada: t.dibuat_pada,
    pencatat: tulisPencatat(t.dicatat_oleh),
  }));
  const baris = ((laporanHasil.data ?? []) as BarisHarian[]).map((b) => ({
    ...b,
    jumlah: Number(b.jumlah),
  }));

  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-extrabold">Laporan</h1>

      {gagal && (
        <PesanGalat>
          Laporan gagal dimuat. Pastikan migrasi database terbaru (migrasi 9)
          sudah dijalankan, lalu muat ulang halaman.
        </PesanGalat>
      )}

      {!gagal && kantong.length === 0 && (
        <div className={kelasKartu + " space-y-3 p-5 text-center"}>
          <p className="font-bold">Belum ada kantong</p>
          <p className="text-sm text-teks-sekunder">
            Laporan muncul setelah ada kantong dan transaksi.
          </p>
          <Link href={`/kantong/kelola?rt=${aktif.id}`} className={kelasTautanTombol}>
            Kelola kantong
          </Link>
        </div>
      )}

      {!gagal && kantong.length > 0 && (
        <LaporanKlien
          rumahTanggaId={aktif.id}
          hariIni={hariIni}
          dataMulai={dari}
          kantong={kantong}
          baris={baris}
          transaksi={transaksi}
        />
      )}
    </section>
  );
}
