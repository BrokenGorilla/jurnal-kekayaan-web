import Link from "next/link";
import { redirect } from "next/navigation";
import { keluar } from "@/app/auth/actions";
import { pakaiContohKantong } from "@/app/kantong/actions";
import { tambahTransaksi } from "@/app/transaksi/actions";
import BarisTransaksi, {
  isianTransaksi,
  type DataTransaksi,
} from "@/components/BarisTransaksi";
import FormAksi from "@/components/FormAksi";
import KartuKantong, { type DataKantong } from "@/components/KartuKantong";
import PesanGalat from "@/components/PesanGalat";
import { kelasKartu, kelasTautanTombol, kelasTombol } from "@/components/gaya";
import { susunPeriode } from "@/lib/anggaran";
import {
  formatBulan,
  formatRupiah,
  formatTanggal,
  formatTanggalHari,
} from "@/lib/format";
import {
  JUMLAH_TRANSAKSI_TAMPIL,
  MAKS_ANGGOTA,
  MAKS_TRANSAKSI,
} from "@/lib/konstanta";
import { ambilRt, muatKonteks } from "@/lib/rumah-tangga";
import { hariIniWib } from "@/lib/waktu";

type Kantong = {
  id: string;
  nama: string;
  limit_bulanan: number;
  limit_harian: number | null;
  limit_mingguan: number | null;
  variabel: boolean;
};

// Satu baris hasil fungsi database ringkasan_kantong (migrasi 8).
type Ringkasan = {
  kantong_id: string;
  hari_ini: string;
  awal_minggu: string;
  awal_bulan: string;
  terpakai_harian: number;
  terpakai_mingguan: number;
  terpakai_bulanan: number;
};

type BarisTransaksiDb = {
  id: string;
  kantong_id: string;
  jumlah: number;
  catatan: string | null;
  tanggal: string;
  dicatat_oleh: string | null;
};

// Beranda (hanya untuk yang sudah login): pemakaian tiap kantong terhadap
// limitnya, formulir catat pengeluaran, dan 20 transaksi terbaru.
export default async function Beranda({ searchParams }: PageProps<"/">) {
  const konteks = await muatKonteks(ambilRt(await searchParams));
  const { supabase, user, aktif, galat } = konteks;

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

  // "Hari ini" menurut Jakarta (WIB), bukan jam server (UTC).
  const hariIni = hariIniWib();

  const [
    kantongHasil,
    anggotaHasil,
    ringkasanHasil,
    transaksiHasil,
    jumlahTransaksiHasil,
    pencatatHasil,
  ] = await Promise.all([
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
    // Periode harian/mingguan/bulanan dihitung di database (zona WIB).
    supabase.rpc("ringkasan_kantong", { p_rumah_tangga_id: aktif.id }),
    supabase
      .from("transaksi")
      .select("id, kantong_id, jumlah, catatan, tanggal, dicatat_oleh")
      .eq("rumah_tangga_id", aktif.id)
      .order("tanggal", { ascending: false })
      .order("dibuat_pada", { ascending: false })
      .limit(JUMLAH_TRANSAKSI_TAMPIL),
    supabase
      .from("transaksi")
      .select("id", { count: "exact", head: true })
      .eq("rumah_tangga_id", aktif.id),
    // Nama pencatat: bagian email sebelum "@", hanya anggota rumah tangga ini.
    supabase.rpc("daftar_pencatat", { p_rumah_tangga_id: aktif.id }),
  ]);

  const kantong = (kantongHasil.data ?? []) as Kantong[];
  const jumlahAnggota = anggotaHasil.count ?? 1;
  const adaGalatBaca = Boolean(kantongHasil.error);
  const ringkasan = (ringkasanHasil.data ?? []) as Ringkasan[];
  const adaRingkasan = !ringkasanHasil.error && ringkasan.length > 0;
  const ringkasanPerKantong = new Map(ringkasan.map((r) => [r.kantong_id, r]));

  const totalLimit = kantong.reduce((jumlah, k) => jumlah + k.limit_bulanan, 0);
  const totalTerpakai = ringkasan.reduce(
    (jumlah, r) => jumlah + r.terpakai_bulanan,
    0,
  );

  // Kartu kantong: gabungan data kantong + hasil ringkasan.
  const kartu: DataKantong[] = kantong.map((k) => {
    const r = ringkasanPerKantong.get(k.id);
    return {
      id: k.id,
      nama: k.nama,
      variabel: k.variabel,
      periode: susunPeriode({
        variabel: k.variabel,
        limit_bulanan: k.limit_bulanan,
        limit_harian: k.limit_harian,
        limit_mingguan: k.limit_mingguan,
        terpakai_harian: r?.terpakai_harian ?? 0,
        terpakai_mingguan: r?.terpakai_mingguan ?? 0,
        terpakai_bulanan: r?.terpakai_bulanan ?? 0,
      }),
    };
  });

  // Nama pencatat per id pengguna.
  const namaPencatat = new Map<string, string>(
    ((pencatatHasil.data ?? []) as { id_pengguna: string; nama: string }[]).map(
      (p) => [p.id_pengguna, p.nama],
    ),
  );
  function tulisPencatat(id: string | null): string {
    if (id === null) return "akun yang sudah dihapus";
    const nama = namaPencatat.get(id);
    if (id === user.id) return `${nama ?? "Anda"} (Anda)`;
    return nama ?? "mantan anggota";
  }

  const namaKantong = new Map(kantong.map((k) => [k.id, k.nama]));
  const daftarTransaksi: DataTransaksi[] = (
    (transaksiHasil.data ?? []) as BarisTransaksiDb[]
  ).map((t) => ({
    id: t.id,
    kantong_id: t.kantong_id,
    jumlah: t.jumlah,
    catatan: t.catatan,
    tanggal: t.tanggal,
    pencatat: tulisPencatat(t.dicatat_oleh),
  }));
  const pilihanKantong = kantong.map((k) => ({ id: k.id, nama: k.nama }));
  const jumlahTransaksi = jumlahTransaksiHasil.count ?? daftarTransaksi.length;
  const batasTercapai = jumlahTransaksi >= MAKS_TRANSAKSI;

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

      {/* Catat pengeluaran: butuh minimal satu kantong. */}
      {kantong.length > 0 && (
        <div className={kelasKartu}>
          <h2 className="mb-3 text-lg font-semibold">Catat pengeluaran</h2>
          {batasTercapai ? (
            <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
              Rumah tangga ini sudah mencapai batas {MAKS_TRANSAKSI} transaksi.
              Hapus transaksi lama dulu sebelum mencatat yang baru.
            </p>
          ) : (
            <FormAksi
              action={tambahTransaksi}
              tombol="Catat pengeluaran"
              hidden={{ rt: aktif.id }}
              fields={isianTransaksi(pilihanKantong, hariIni)}
            />
          )}
        </div>
      )}

      {kantong.length > 0 && (
        <div className="space-y-3">
          <div>
            <h2 className="text-lg font-semibold">Pemakaian kantong</h2>
            {adaRingkasan ? (
              <>
                <p className="mt-1 text-sm text-slate-600">
                  Terpakai bulan {formatBulan(ringkasan[0].awal_bulan)}{" "}
                  <span className="font-semibold text-slate-900">
                    {formatRupiah(totalTerpakai)}
                  </span>{" "}
                  dari limit {formatRupiah(totalLimit)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Hari ini {formatTanggalHari(ringkasan[0].hari_ini)} · minggu
                  dimulai Senin {formatTanggal(ringkasan[0].awal_minggu)} ·
                  semua menurut waktu Jakarta (WIB).
                </p>
              </>
            ) : (
              <p className="mt-1 text-sm text-slate-600">
                Total limit bulanan{" "}
                <span className="font-semibold text-slate-900">
                  {formatRupiah(totalLimit)}
                </span>
              </p>
            )}
          </div>

          {!adaRingkasan && (
            <PesanGalat>
              Pemakaian kantong gagal dimuat, jadi hanya limit yang tampil. Pastikan
              migrasi database terbaru sudah dijalankan (lihat README), lalu muat
              ulang halaman.
            </PesanGalat>
          )}

          <ul className="space-y-3">
            {adaRingkasan
              ? kartu.map((k) => <KartuKantong key={k.id} kantong={k} />)
              : kantong.map((k) => (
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
                  </li>
                ))}
          </ul>
        </div>
      )}

      {kantong.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-lg font-semibold">Transaksi terbaru</h2>
            <p className="text-xs text-slate-500">
              {jumlahTransaksi} dari {MAKS_TRANSAKSI} transaksi
            </p>
          </div>

          {transaksiHasil.error && (
            <PesanGalat>
              Daftar transaksi gagal dimuat. Pastikan migrasi database terbaru
              sudah dijalankan, lalu muat ulang halaman.
            </PesanGalat>
          )}
          {!transaksiHasil.error && daftarTransaksi.length === 0 && (
            <p className="text-sm text-slate-600">
              Belum ada transaksi. Catat pengeluaran pertama Anda di atas.
            </p>
          )}
          {daftarTransaksi.length > 0 && (
            <>
              <p className="text-sm text-slate-600">
                {daftarTransaksi.length < jumlahTransaksi
                  ? `Menampilkan ${daftarTransaksi.length} yang terbaru. `
                  : ""}
                Semua anggota rumah tangga boleh mengubah dan menghapus
                transaksi.
              </p>
              <ul className="space-y-3">
                {daftarTransaksi.map((t) => (
                  <BarisTransaksi
                    key={t.id}
                    transaksi={t}
                    namaKantong={namaKantong.get(t.kantong_id) ?? "Kantong"}
                    kantong={pilihanKantong}
                    hariIni={hariIni}
                    rumahTanggaId={aktif.id}
                  />
                ))}
              </ul>
            </>
          )}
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
      </div>

      <form action={keluar}>
        <button type="submit" className={kelasTombol.sekunder}>
          Keluar
        </button>
      </form>
    </section>
  );
}
