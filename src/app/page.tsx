import Link from "next/link";
import { redirect } from "next/navigation";
import { pakaiContohKantong } from "@/app/kantong/actions";
import { tambahTransaksi } from "@/app/transaksi/actions";
import AnggotaHeader from "@/components/AnggotaHeader";
import BarisCincinKantong from "@/components/BarisCincinKantong";
import { isianTransaksi } from "@/components/BarisTransaksi";
import DaftarTransaksi, {
  type DataTransaksiLembar,
} from "@/components/DaftarTransaksi";
import FormAksi from "@/components/FormAksi";
import Hero from "@/components/Hero";
import PesanGalat from "@/components/PesanGalat";
import {
  kelasJudulBagian,
  kelasKartu,
  kelasPesan,
  kelasTautanTombol,
} from "@/components/gaya";
import { hitungStatus, persenTerpakai } from "@/lib/anggaran";
import { formatRupiah, formatTanggalHari } from "@/lib/format";
import {
  JUMLAH_TRANSAKSI_TAMPIL,
  MAKS_TRANSAKSI,
} from "@/lib/konstanta";
import { buatPenulisPencatat } from "@/lib/pencatat";
import { CATATAN_ANGKA_KANTONG, teksPribadiLain } from "@/lib/pribadi";
import { ambilRt, muatKonteks } from "@/lib/rumah-tangga";
import {
  sisaHariBulan,
  statusKeseluruhan,
  susunDataKantong,
  TEKS_STATUS,
  urutPersenTertinggi,
} from "@/lib/tampilan";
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

// Satu baris hasil fungsi database ringkasan_pribadi_lain (migrasi 11): jumlah
// transaksi PRIBADI anggota lain, tanpa kantong (hanya ikut ke total).
type RingkasanLain = {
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
  dibuat_pada: string;
  pribadi: boolean;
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
    lainHasil,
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
      .select(
        "id, kantong_id, jumlah, catatan, tanggal, dicatat_oleh, dibuat_pada, pribadi",
      )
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
    // Pengeluaran pribadi anggota lain (hanya angka): ikut ke TOTAL saja.
    supabase.rpc("ringkasan_pribadi_lain", { p_rumah_tangga_id: aktif.id }),
  ]);

  const kantong = (kantongHasil.data ?? []) as Kantong[];
  const jumlahAnggota = anggotaHasil.count ?? 1;
  const adaGalatBaca = Boolean(kantongHasil.error);
  const ringkasan = (ringkasanHasil.data ?? []) as Ringkasan[];
  const adaRingkasan = !ringkasanHasil.error && ringkasan.length > 0;

  const totalLimit = kantong.reduce((jumlah, k) => jumlah + k.limit_bulanan, 0);
  const lainBulanan = Number(
    ((lainHasil.data ?? []) as RingkasanLain[])[0]?.terpakai_bulanan ?? 0,
  );
  const totalTerpakai =
    ringkasan.reduce((jumlah, r) => jumlah + r.terpakai_bulanan, 0) + lainBulanan;

  // Data kantong siap tampil (gabungan kantong + ringkasan), diurutkan dari
  // persen periode-terparah tertinggi untuk baris cincin.
  const kartu = susunDataKantong(kantong, ringkasan);
  const kartuUrut = urutPersenTertinggi(kartu);

  // Nama pencatat per id pengguna.
  const daftarPencatat = (pencatatHasil.data ?? []) as {
    id_pengguna: string;
    nama: string;
  }[];
  const namaPencatat = new Map<string, string>(
    daftarPencatat.map((p) => [p.id_pengguna, p.nama]),
  );
  const tulisPencatat = buatPenulisPencatat(daftarPencatat, user.id);

  // Nama anggota untuk lingkaran inisial di header (pengguna sendiri dulu).
  // Hanya huruf pertamanya yang tampil; email tidak pernah ditampilkan.
  const namaAnggota = [
    namaPencatat.get(user.id) ?? "",
    ...[...namaPencatat.entries()]
      .filter(([id]) => id !== user.id)
      .map(([, nama]) => nama),
  ];

  const daftarTransaksi: DataTransaksiLembar[] = (
    (transaksiHasil.data ?? []) as BarisTransaksiDb[]
  ).map((t) => ({
    id: t.id,
    kantong_id: t.kantong_id,
    jumlah: t.jumlah,
    catatan: t.catatan,
    tanggal: t.tanggal,
    dibuat_pada: t.dibuat_pada,
    pencatat: tulisPencatat(t.dicatat_oleh),
    pribadi: t.pribadi,
    milikku: t.dicatat_oleh === user.id,
  }));
  const pilihanKantong = kantong.map((k) => ({ id: k.id, nama: k.nama }));
  const kantongLembar = kantong.map((k) => ({
    id: k.id,
    nama: k.nama,
    limit_bulanan: k.limit_bulanan,
  }));
  const jumlahTransaksi = jumlahTransaksiHasil.count ?? daftarTransaksi.length;
  const batasTercapai = jumlahTransaksi >= MAKS_TRANSAKSI;

  // Angka ringkasan untuk hero (hanya dihitung dari data yang sudah ada).
  const sisaTotal = totalLimit - totalTerpakai;
  const persenTotal = persenTerpakai(totalTerpakai, totalLimit);
  // Status = yang terburuk antara semua kantong dan total (total sudah memuat
  // pengeluaran pribadi anggota lain, yang tidak ada di kantong mana pun).
  const urutanStatus = { aman: 0, dekat: 1, lewat: 2 } as const;
  const statusKantong = statusKeseluruhan(kartu);
  const statusTotal = hitungStatus(totalTerpakai, totalLimit);
  const statusGabungan =
    urutanStatus[statusTotal] > urutanStatus[statusKantong]
      ? statusTotal
      : statusKantong;
  const tanggalHariIni = adaRingkasan ? ringkasan[0].hari_ini : hariIni;

  return (
    <section className="space-y-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-teks-sekunder">
            {formatTanggalHari(tanggalHariIni)}
          </p>
          <h1 className="text-2xl font-extrabold">Beranda</h1>
        </div>
        <AnggotaHeader
          nama={namaAnggota}
          total={Math.max(jumlahAnggota, namaAnggota.length)}
          href={`/undang?rt=${aktif.id}`}
        />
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
          <Link
            href={`/kantong/kelola?rt=${aktif.id}`}
            className={kelasTautanTombol}
          >
            Kelola kantong
          </Link>
        </div>
      )}

      {kantong.length > 0 &&
        (adaRingkasan ? (
          <Hero
            label="Sisa bulan ini"
            angka={formatRupiah(sisaTotal)}
            cincin={{
              persen: persenTotal,
              status: hitungStatus(totalTerpakai, totalLimit),
              teks: `${persenTotal}%`,
            }}
            chip={[
              {
                label: "Sisa hari",
                nilai: `${sisaHariBulan(ringkasan[0].hari_ini)} hari`,
              },
              { label: "Terpakai", nilai: formatRupiah(totalTerpakai) },
              { label: "Status", nilai: TEKS_STATUS[statusGabungan] },
            ]}
          />
        ) : (
          <Hero label="Total limit bulanan" angka={formatRupiah(totalLimit)} />
        ))}

      {kantong.length > 0 && adaRingkasan && lainBulanan > 0 && (
        <p className="-mt-3 text-xs text-teks-sekunder">
          {teksPribadiLain(formatRupiah(lainBulanan))} bulan ini.
        </p>
      )}
      {lainHasil.error && (
        <PesanGalat>
          Angka pengeluaran pribadi anggota lain gagal dimuat, jadi total di atas
          bisa kurang dari sebenarnya. Pastikan migrasi 11 sudah dijalankan (lihat
          README), lalu muat ulang halaman.
        </PesanGalat>
      )}

      {kantong.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className={kelasJudulBagian}>Kantong</h2>
            <Link
              href={`/kantong?rt=${aktif.id}`}
              className="-mr-2 flex min-h-11 items-center px-2 text-sm font-semibold text-teal-tengah underline"
            >
              Semua
            </Link>
          </div>

          <p className="text-xs text-teks-sekunder">{CATATAN_ANGKA_KANTONG}</p>

          {!adaRingkasan && (
            <PesanGalat>
              Pemakaian kantong gagal dimuat, jadi hanya limit yang tampil. Pastikan
              migrasi database terbaru sudah dijalankan (lihat README), lalu muat
              ulang halaman.
            </PesanGalat>
          )}

          {adaRingkasan ? (
            <BarisCincinKantong kantong={kartuUrut} />
          ) : (
            <ul className="grid grid-cols-2 items-start gap-3">
              {kantong.map((k) => (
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
          )}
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
              {jumlahTransaksi} terlihat · batas {MAKS_TRANSAKSI} untuk semua
              (termasuk pribadi)
            </p>
          </div>

          {transaksiHasil.error && (
            <PesanGalat>
              Daftar transaksi gagal dimuat. Pastikan migrasi database terbaru
              sudah dijalankan, lalu muat ulang halaman.
            </PesanGalat>
          )}
          {!transaksiHasil.error && daftarTransaksi.length > 0 && (
            <p className="text-sm text-teks-sekunder">
              {daftarTransaksi.length < jumlahTransaksi
                ? `Menampilkan ${daftarTransaksi.length} yang terbaru. `
                : ""}
              Ketuk transaksi untuk melihat rincian, memindahkan, mengubah, atau
              menghapusnya. Semua anggota rumah tangga boleh melakukannya.
            </p>
          )}
          {!transaksiHasil.error && (
            <DaftarTransaksi
              namaDaftar="Transaksi terbaru"
              transaksi={daftarTransaksi}
              kantong={kantongLembar}
              rumahTanggaId={aktif.id}
              hariIni={hariIni}
              kosong="Belum ada transaksi. Catat pengeluaran pertama Anda di atas."
            />
          )}
        </div>
      )}

    </section>
  );
}
