import Link from "next/link";
import { redirect } from "next/navigation";
import { pakaiContohKantong } from "@/app/kantong/actions";
import { tambahTransaksi } from "@/app/transaksi/actions";
import BarisTransaksi, {
  isianTransaksi,
  type DataTransaksi,
} from "@/components/BarisTransaksi";
import FormAksi from "@/components/FormAksi";
import Hero from "@/components/Hero";
import KartuKantong, { type DataKantong } from "@/components/KartuKantong";
import NavBawah from "@/components/NavBawah";
import PesanGalat from "@/components/PesanGalat";
import {
  kelasJudulBagian,
  kelasKartu,
  kelasPesan,
  kelasTautanTombol,
} from "@/components/gaya";
import { persenTerpakai, susunPeriode } from "@/lib/anggaran";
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
        <h1 className="text-2xl font-extrabold">Beranda</h1>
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

  // Angka ringkasan untuk hero (hanya hitung ulang dari data yang sudah ada).
  const sisaTotal = totalLimit - totalTerpakai;

  return (
    <section className="space-y-6 pb-28">
      <div>
        <h1 className="text-2xl font-extrabold">{aktif.nama}</h1>
        <p className="mt-1 text-sm text-teks-sekunder">
          {jumlahAnggota} dari {MAKS_ANGGOTA} anggota · Masuk sebagai{" "}
          <span className="break-all font-semibold text-tinta">
            {user.email}
          </span>
        </p>
      </div>

      {adaGalatBaca && (
        <PesanGalat>Daftar kantong gagal dimuat. Coba muat ulang halaman.</PesanGalat>
      )}

      {!adaGalatBaca && kantong.length === 0 && (
        <div className={kelasKartu + " space-y-3 text-center"}>
          <p className="font-bold">Belum ada kantong</p>
          <p className="text-sm text-teks-sekunder">
            Mulai cepat dengan 9 kantong contoh (asumsi gaji UMP Jakarta
            Rp5.730.000 per bulan). Semuanya bisa diubah, dihapus, dan
            ditambah.
          </p>
          <FormAksi
            action={pakaiContohKantong}
            tombol="Pakai contoh kantong"
            hidden={{ rt: aktif.id }}
          />
          <p className="text-xs text-teks-sekunder">
            Atau tambah sendiri lewat “Kelola kantong” di bawah.
          </p>
          <Link href={`/kantong?rt=${aktif.id}`} className={kelasTautanTombol}>
            Kelola kantong
          </Link>
        </div>
      )}

      {kantong.length > 0 && (
        <div className="space-y-4">
          {adaRingkasan ? (
            <Hero
              label={`Terpakai bulan ${formatBulan(ringkasan[0].awal_bulan)}`}
              angka={formatRupiah(totalTerpakai)}
              chip={[
                { label: "Limit", nilai: formatRupiah(totalLimit) },
                sisaTotal >= 0
                  ? { label: "Sisa", nilai: formatRupiah(sisaTotal) }
                  : { label: "Lebih", nilai: formatRupiah(-sisaTotal) },
                {
                  label: "Terpakai",
                  nilai: `${persenTerpakai(totalTerpakai, totalLimit)}%`,
                },
              ]}
            />
          ) : (
            <Hero
              label="Total limit bulanan"
              angka={formatRupiah(totalLimit)}
            />
          )}
          {adaRingkasan && (
            <p className="px-1 text-xs text-teks-sekunder">
              Hari ini {formatTanggalHari(ringkasan[0].hari_ini)} · minggu
              dimulai Senin {formatTanggal(ringkasan[0].awal_minggu)} · semua
              menurut waktu Jakarta (WIB).
            </p>
          )}
        </div>
      )}

      {kantong.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className={kelasJudulBagian}>Pemakaian kantong</h2>
            <Link
              href={`/kantong?rt=${aktif.id}`}
              className="-mr-2 flex min-h-11 items-center px-2 text-sm font-semibold text-teal-tengah underline"
            >
              Kelola kantong
            </Link>
          </div>

          {!adaRingkasan && (
            <PesanGalat>
              Pemakaian kantong gagal dimuat, jadi hanya limit yang tampil. Pastikan
              migrasi database terbaru sudah dijalankan (lihat README), lalu muat
              ulang halaman.
            </PesanGalat>
          )}

          <ul className="grid grid-cols-2 items-start gap-3">
            {adaRingkasan
              ? kartu.map((k) => <KartuKantong key={k.id} kantong={k} />)
              : kantong.map((k) => (
                  <li key={k.id} className={kelasKartu + " p-3.5"}>
                    <p className="break-words text-[15px] font-bold leading-snug">
                      {k.nama}
                    </p>
                    <p className="mt-2 text-sm font-bold text-teal-tengah">
                      {formatRupiah(k.limit_bulanan)}
                    </p>
                    <p className="text-xs text-teks-sekunder">per bulan</p>
                  </li>
                ))}
          </ul>
        </div>
      )}

      {/* Catat pengeluaran: butuh minimal satu kantong. Tombol "+" di
          navigasi bawah menuju bagian ini (#catat). */}
      {kantong.length > 0 && (
        <div id="catat" className={kelasKartu + " scroll-mt-4 p-5"}>
          <h2 className={kelasJudulBagian + " mb-4"}>Catat pengeluaran</h2>
          {batasTercapai ? (
            <p className={kelasPesan.peringatan}>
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
          <div className="flex items-baseline justify-between gap-2">
            <h2 className={kelasJudulBagian}>Transaksi terbaru</h2>
            <p className="text-xs text-teks-sekunder">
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
            <p className="text-sm text-teks-sekunder">
              Belum ada transaksi. Catat pengeluaran pertama Anda di atas.
            </p>
          )}
          {daftarTransaksi.length > 0 && (
            <>
              <p className="text-sm text-teks-sekunder">
                {daftarTransaksi.length < jumlahTransaksi
                  ? `Menampilkan ${daftarTransaksi.length} yang terbaru. `
                  : ""}
                Semua anggota rumah tangga boleh mengubah dan menghapus
                transaksi.
              </p>
              <ul className="divide-y divide-latar overflow-hidden rounded-kartu bg-white shadow-sm shadow-teal-gelap/5">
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

      <NavBawah rt={aktif.id} aktif="beranda" />
    </section>
  );
}
