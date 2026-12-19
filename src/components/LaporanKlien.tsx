"use client";

// Isi halaman Laporan: mode Minggu dan Bulan. Semua data (setahun berjalan)
// sudah dimuat server sekali; berpindah minggu, tanggal, atau bulan di sini
// HANYA mengubah tampilan dari data yang sama, tanpa meminta ke server lagi.
// Setelah sebuah transaksi diubah/dihapus lewat lembar, server mengirim data
// baru dan angka di sini langsung ikut berubah.
//
// Semua angka dihitung di src/lib/laporan.ts (murni dan diuji). File ini
// hanya menyusun tampilan.

import Link from "next/link";
import { useMemo, useState } from "react";
import CincinPersen from "@/components/CincinPersen";
import DaftarTransaksi, {
  type DataTransaksiLembar,
} from "@/components/DaftarTransaksi";
import IkonKantong from "@/components/IkonKantong";
import { formatRupiah } from "@/lib/format";
import {
  awalBulan,
  awalMinggu,
  akhirBulan,
  bandingkanMinggu,
  bilahLaporan,
  geserBulan,
  geserMinggu,
  hariMinggu,
  hariTanggal,
  hariTanggalLengkap,
  jatahHarian,
  JUDUL_KALENDER,
  kantongPembanding,
  labelBatang,
  namaBulanPendek,
  namaBulanTahun,
  persenJatah,
  pindahBulan,
  skalaBatang,
  statusBulan,
  statusHari,
  susunKalender,
  tambahHari,
  tanggalAdaData,
  tambahPribadiLain,
  petaPribadiLain,
  tanggalPendek,
  tinggiBatang,
  totalPerHari,
  totalPerKantong,
  totalRentang,
  type BarisHarian,
  type BarisPribadiLain,
  type KantongLaporan,
} from "@/lib/laporan";
import {
  CATATAN_ANGKA_KANTONG,
  teksPribadiLain,
} from "@/lib/pribadi";

type Mode = "minggu" | "bulan";

const MAKS_BATANG = 150;
const TINGGI_AREA = 160;
const MAKS_TRANSAKSI_HARI = 8;

function Ikon({
  children,
  ukuran = 20,
  tebal = 2.2,
}: {
  children: React.ReactNode;
  ukuran?: number;
  tebal?: number;
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width={ukuran}
      height={ukuran}
      fill="none"
      stroke="currentColor"
      strokeWidth={tebal}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}

const PANAH_KIRI = <path d="M15 5l-7 7 7 7" />;
const PANAH_KANAN = <path d="M9 5l7 7-7 7" />;

// Tombol panah 44px (latar abu-mint, sudut 14).
function TombolPanah({
  arah,
  label,
  mati,
  onKlik,
}: {
  arah: "kiri" | "kanan";
  label: string;
  mati: boolean;
  onKlik: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={mati}
      onClick={onKlik}
      className="grid h-11 w-11 shrink-0 place-items-center rounded-ikon bg-latar text-teal-gelap disabled:opacity-40"
    >
      <Ikon>{arah === "kiri" ? PANAH_KIRI : PANAH_KANAN}</Ikon>
    </button>
  );
}

export default function LaporanKlien({
  rumahTanggaId,
  hariIni,
  dataMulai,
  kantong,
  baris,
  pribadiLain,
  transaksi,
}: {
  rumahTanggaId: string;
  hariIni: string;
  // Tanggal paling awal yang datanya dimuat (selalu hari Senin).
  dataMulai: string;
  kantong: KantongLaporan[];
  baris: BarisHarian[];
  // Jumlah pribadi anggota LAIN per tanggal (tanpa kantong): hanya ikut ke
  // total hari, minggu, dan bulan, dan ke perbandingan dengan jatah harian.
  pribadiLain: BarisPribadiLain[];
  transaksi: DataTransaksiLembar[];
}) {
  const [mode, setMode] = useState<Mode>("minggu");
  const [dipilih, setDipilih] = useState(hariIni);
  const [kalenderBuka, setKalenderBuka] = useState(false);
  const [bulan, setBulan] = useState(awalBulan(hariIni));

  const jatah = useMemo(() => jatahHarian(kantong), [kantong]);
  const pembanding = useMemo(() => kantongPembanding(kantong), [kantong]);
  const lain = useMemo(() => petaPribadiLain(pribadiLain), [pribadiLain]);
  const perHariSemua = useMemo(
    () => tambahPribadiLain(totalPerHari(baris), lain),
    [baris, lain],
  );
  // Pengeluaran pribadi orang lain tak punya kantong, jadi dihitung ke jatah
  // harian bersama (keputusan produk).
  const perHariBanding = useMemo(
    () => tambahPribadiLain(totalPerHari(baris, pembanding), lain),
    [baris, pembanding, lain],
  );
  const adaData = useMemo(() => tanggalAdaData(baris, lain), [baris, lain]);

  const kantongLembar = useMemo(
    () =>
      kantong.map((k) => ({ id: k.id, nama: k.nama, limit_bulanan: k.limit_bulanan })),
    [kantong],
  );
  const pemakaianLokal = useMemo(() => ({ baris, dataMulai }), [baris, dataMulai]);

  // ---------------- Minggu ----------------
  const awal = awalMinggu(dipilih);
  const akhir = tambahHari(awal, 6);
  const hari = hariMinggu(awal);
  const nilaiBatang = hari.map((d) => perHariBanding.get(d) ?? 0);
  const skala = skalaBatang(jatah, nilaiBatang);
  const totalMinggu = totalRentang(perHariSemua, awal, akhir);
  const banding = bandingkanMinggu(perHariSemua, awal, hariIni, dataMulai);
  const mingguIniMemuatHariIni = akhir >= hariIni;

  const belanjaHari = perHariBanding.get(dipilih) ?? 0;
  const totalHari = perHariSemua.get(dipilih) ?? 0;
  const angkaHari = jatah === null ? totalHari : belanjaHari;
  const statusDipilih = statusHari(adaData.has(dipilih), belanjaHari, jatah);
  const persenHari = jatah === null ? 0 : persenJatah(belanjaHari, jatah);
  const transaksiHari = transaksi.filter((t) => t.tanggal === dipilih);
  const lainHari = lain.get(dipilih) ?? 0;

  function pilihTanggal(d: string) {
    if (d > hariIni || d < dataMulai) return;
    setDipilih(d);
  }
  function geserKalender(selisih: number) {
    const hasil = geserBulan(dipilih, selisih, hariIni);
    setDipilih(hasil < dataMulai ? dataMulai : hasil);
  }

  const kalender = useMemo(() => susunKalender(dipilih), [dipilih]);
  const awalBulanKalender = awalBulan(dipilih);
  const kalenderMundurMati = awalBulanKalender <= awalBulan(dataMulai);
  const kalenderMajuMati = awalBulanKalender >= awalBulan(hariIni);

  // ---------------- Bulan ----------------
  const awalB = awalBulan(bulan);
  const akhirB = akhirBulan(bulan);
  const perKantongBulan = useMemo(
    () => totalPerKantong(baris, awalB, akhirB),
    [baris, awalB, akhirB],
  );
  const lainBulan = totalRentang(lain, awalB, akhirB);
  const totalBulan =
    [...perKantongBulan.values()].reduce((a, b) => a + b, 0) + lainBulan;
  const limitBulan = kantong.reduce((a, k) => a + k.limit_bulanan, 0);
  const persenBulan = limitBulan > 0 ? Math.floor((totalBulan * 100) / limitBulan) : 0;
  const nomorBulan = Number(bulan.slice(5, 7));
  const nomorBulanIni = Number(hariIni.slice(5, 7));
  const kelompok = [
    { judul: "Harian", daftar: kantong.filter((k) => k.variabel) },
    { judul: "Lainnya", daftar: kantong.filter((k) => !k.variabel) },
  ].filter((g) => g.daftar.length > 0);

  return (
    <div className="space-y-4">
      {/* Pilihan Minggu | Bulan */}
      <div
        role="group"
        aria-label="Jenis laporan"
        className="grid grid-cols-2 gap-1 rounded-tombol bg-white p-1 shadow-sm shadow-teal-gelap/5"
      >
        {(["minggu", "bulan"] as const).map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={mode === m}
            onClick={() => setMode(m)}
            className={`min-h-11 rounded-[12px] text-sm font-bold ${mode === m ? "bg-tinta text-white" : "text-tinta"}`}
          >
            {m === "minggu" ? "Minggu" : "Bulan"}
          </button>
        ))}
      </div>

      {mode === "minggu" && (
        <>
          {/* 1. Pilih minggu + kalender */}
          <section
            aria-label="Pilih minggu"
            className="rounded-kartu bg-white p-4 shadow-sm shadow-teal-gelap/5"
          >
            <div className="flex items-center gap-2">
              <TombolPanah
                arah="kiri"
                label="Minggu sebelumnya"
                mati={awal <= dataMulai}
                onKlik={() => setDipilih(geserMinggu(dipilih, -1, hariIni))}
              />
              <button
                type="button"
                aria-expanded={kalenderBuka}
                aria-controls="kalender-laporan"
                onClick={() => setKalenderBuka((b) => !b)}
                className="flex min-h-11 min-w-0 flex-1 items-center justify-center gap-2 rounded-ikon bg-tinta px-3 text-sm font-bold text-white"
              >
                <span className="text-kuning">
                  <Ikon ukuran={18}>
                    <rect x="3.5" y="5" width="17" height="15" rx="2.5" />
                    <path d="M3.5 10h17M8 3v4M16 3v4" />
                  </Ikon>
                </span>
                <span className="truncate">
                  {tanggalPendek(awal)} – {tanggalPendek(akhir)}
                </span>
                <span
                  className={`transition-transform ${kalenderBuka ? "rotate-180" : ""}`}
                >
                  <Ikon ukuran={16}>
                    <path d="M6 9l6 6 6-6" />
                  </Ikon>
                </span>
              </button>
              <TombolPanah
                arah="kanan"
                label="Minggu berikutnya"
                mati={mingguIniMemuatHariIni}
                onKlik={() => setDipilih(geserMinggu(dipilih, 1, hariIni))}
              />
            </div>

            {kalenderBuka && (
              <div id="kalender-laporan" className="mt-4">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <TombolPanah
                    arah="kiri"
                    label="Bulan sebelumnya"
                    mati={kalenderMundurMati}
                    onKlik={() => geserKalender(-1)}
                  />
                  <p className="text-sm font-extrabold text-tinta">
                    {namaBulanTahun(dipilih)}
                  </p>
                  <TombolPanah
                    arah="kanan"
                    label="Bulan berikutnya"
                    mati={kalenderMajuMati}
                    onKlik={() => geserKalender(1)}
                  />
                </div>
                <div role="grid" aria-label={`Kalender ${namaBulanTahun(dipilih)}`}>
                  <div role="row" className="grid grid-cols-7 text-center">
                    {JUDUL_KALENDER.map((j) => (
                      <span
                        key={j}
                        role="columnheader"
                        className="py-1 text-[11px] font-bold text-teks-sekunder"
                      >
                        {j}
                      </span>
                    ))}
                  </div>
                  {kalender.map((minggu, i) => (
                    <div role="row" key={i} className="grid grid-cols-7">
                      {minggu.map((d, j) => {
                        if (d === null) return <span key={j} role="gridcell" />;
                        const mati = d > hariIni || d < dataMulai;
                        const terpilih = d === dipilih;
                        const dalamMinggu = d >= awal && d <= akhir;
                        const st = statusHari(
                          adaData.has(d),
                          perHariBanding.get(d) ?? 0,
                          jatah,
                        );
                        return (
                          <span key={j} role="gridcell" className="grid place-items-center">
                            <button
                              type="button"
                              disabled={mati}
                              onClick={() => pilihTanggal(d)}
                              aria-pressed={terpilih}
                              aria-label={`${hariTanggalLengkap(d)}${
                                st === "aman"
                                  ? ", dalam jatah harian"
                                  : st === "lewat"
                                    ? ", lewat jatah harian"
                                    : st === "netral"
                                      ? ", ada transaksi"
                                      : ", tidak ada transaksi"
                              }`}
                              className={`relative flex h-[42px] w-full max-w-[44px] flex-col items-center justify-center rounded-[12px] text-sm font-bold ${
                                terpilih
                                  ? "bg-teal-gelap text-white"
                                  : mati
                                    ? "text-[#9AA8AC]"
                                    : dalamMinggu
                                      ? "bg-mint text-tinta"
                                      : "text-tinta"
                              }`}
                            >
                              <span>{Number(d.slice(8, 10))}</span>
                              <span
                                aria-hidden="true"
                                className={`mt-0.5 h-[5px] w-[5px] rounded-full ${
                                  st === "aman"
                                    ? terpilih
                                      ? "bg-mint"
                                      : "bg-teal-tengah"
                                    : st === "lewat"
                                      ? "bg-kuning-titik"
                                      : "bg-transparent"
                                }`}
                              />
                            </button>
                          </span>
                        );
                      })}
                    </div>
                  ))}
                </div>
                {jatah !== null && (
                  <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-teks-sekunder">
                    <span className="flex items-center gap-1.5">
                      <span aria-hidden="true" className="h-2 w-2 rounded-full bg-teal-tengah" />
                      ≤ jatah harian
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span aria-hidden="true" className="h-2 w-2 rounded-full bg-kuning-titik" />
                      lewat jatah
                    </span>
                  </p>
                )}
              </div>
            )}
          </section>

          {/* 2. Total minggu + grafik batang */}
          <section
            aria-label="Belanja satu minggu"
            className="rounded-hero bg-white p-4 shadow-sm shadow-teal-gelap/5"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-teks-sekunder">
                  Total belanja minggu ini
                </p>
                <p className="mt-1 break-words text-[30px] font-extrabold leading-tight text-tinta">
                  {formatRupiah(totalMinggu)}
                </p>
              </div>
              {banding && (
                <p
                  className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-extrabold ${
                    banding.arah === "naik"
                      ? "bg-coral-pucat text-teks-coral"
                      : "bg-latar text-teal-gelap"
                  }`}
                >
                  <span aria-hidden="true">
                    {banding.arah === "naik" ? "▲" : "▼"} {banding.persen}%
                    {banding.arah === "naik" ? " vs minggu lalu" : ""}
                  </span>
                  <span className="sr-only">
                    {banding.arah === "naik" ? "Naik" : "Turun"} {banding.persen}{" "}
                    persen dibanding minggu lalu
                  </span>
                </p>
              )}
            </div>

            <div
              className="relative mt-4"
              style={{ height: TINGGI_AREA }}
              role="group"
              aria-label="Grafik belanja harian"
            >
              {jatah !== null && (
                <div
                  aria-hidden="true"
                  className="absolute inset-x-0 border-t-2 border-dashed border-teal-gelap"
                  style={{ bottom: tinggiBatang(jatah, skala, MAKS_BATANG) }}
                />
              )}
              <ul className="absolute inset-0 grid grid-cols-7">
                {hari.map((d, i) => {
                  const nilai = nilaiBatang[i];
                  const terpilih = d === dipilih;
                  const mati = d > hariIni;
                  const st = statusHari(adaData.has(d), nilai, jatah);
                  const tinggi =
                    st === "kosong" ? 6 : Math.max(6, tinggiBatang(nilai, skala, MAKS_BATANG));
                  const warna = terpilih
                    ? "bg-teal-gelap outline outline-[3px] outline-kuning"
                    : st === "kosong"
                      ? "bg-batang-kosong"
                      : st === "lewat"
                        ? "bg-kuning"
                        : "bg-mint ring-1 ring-teal-tengah/40";
                  return (
                    <li key={d} className="h-full">
                      <button
                        type="button"
                        disabled={mati}
                        onClick={() => pilihTanggal(d)}
                        aria-pressed={terpilih}
                        aria-label={`${hariTanggalLengkap(d)}: ${formatRupiah(
                          jatah === null ? (perHariSemua.get(d) ?? 0) : nilai,
                        )}${
                          st === "lewat"
                            ? ", lewat jatah harian"
                            : st === "aman"
                              ? ", dalam jatah harian"
                              : st === "kosong"
                                ? ", tidak ada transaksi"
                                : ""
                        }`}
                        className="flex h-full w-full items-end justify-center disabled:opacity-40"
                      >
                        <span
                          aria-hidden="true"
                          className={`block w-7 rounded-t-[8px] ${warna}`}
                          style={{ height: tinggi }}
                        />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
            <ul aria-hidden="true" className="mt-2 grid grid-cols-7 text-center">
              {hari.map((d) => (
                <li
                  key={d}
                  className={`text-[11px] ${d === dipilih ? "font-extrabold text-tinta" : "font-medium text-teks-sekunder"}`}
                >
                  {labelBatang(d)}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-teks-sekunder">
              {jatah === null
                ? "Batang = total belanja semua kantong per hari. Belum ada kantong dengan limit harian, jadi belum ada jatah harian."
                : `Batang = belanja di kantong yang punya limit harian, ditambah pengeluaran pribadi anggota lain (tanpa kantong). Garis putus-putus = jatah harian ${formatRupiah(jatah)}. “Total belanja” di atas menghitung semua kantong.`}
            </p>
          </section>

          {/* 3. Analisis tanggal terpilih */}
          <section
            aria-label={`Rincian ${hariTanggalLengkap(dipilih)}`}
            className="rounded-hero p-4 text-white"
            style={{ background: "linear-gradient(150deg, #042F34, #16232B)" }}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-mint">{hariTanggal(dipilih)}</p>
                <p className="mt-1 break-words text-[26px] font-extrabold leading-tight">
                  {formatRupiah(angkaHari)}
                </p>
                {jatah !== null && statusDipilih !== "kosong" && (
                  <p
                    className={`mt-2 inline-block rounded-full px-3 py-1 text-xs font-extrabold ${
                      statusDipilih === "aman"
                        ? "bg-mint text-teal-gelap"
                        : "bg-kuning text-teal-gelap"
                    }`}
                  >
                    {statusDipilih === "aman"
                      ? `● aman, sisa ${formatRupiah(jatah - belanjaHari)}`
                      : `▲ lewat ${formatRupiah(belanjaHari - jatah)}`}
                  </p>
                )}
                {jatah !== null && totalHari !== belanjaHari && (
                  <p className="mt-2 text-xs text-white">
                    Total semua kantong: {formatRupiah(totalHari)}
                  </p>
                )}
              </div>
              {jatah !== null && (
                <CincinPersen
                  persen={persenHari}
                  status={persenHari >= 100 ? "lewat" : "aman"}
                  ukuran={84}
                  tebal={8}
                  gelap
                >
                  <span className="text-center leading-tight">
                    <span className="block text-base font-extrabold">{persenHari}%</span>
                    <span className="block text-[10px] font-semibold text-white">
                      dari jatah
                    </span>
                  </span>
                </CincinPersen>
              )}
            </div>

            <div className="mt-4 border-t border-white/15 pt-3">
              <DaftarTransaksi
                namaDaftar={`Transaksi ${hariTanggal(dipilih)}`}
                gaya="gelap"
                transaksi={transaksiHari}
                maksTampil={MAKS_TRANSAKSI_HARI}
                kantong={kantongLembar}
                rumahTanggaId={rumahTanggaId}
                hariIni={hariIni}
                pemakaianLokal={pemakaianLokal}
                kosong={
                  lainHari > 0
                    ? "Tidak ada transaksi yang bisa Anda lihat di tanggal ini"
                    : "Tidak ada belanja di tanggal ini"
                }
              />
              {lainHari > 0 && (
                <p className="mt-2 text-xs font-semibold text-white">
                  + {formatRupiah(lainHari)} pengeluaran pribadi anggota lain
                  (tanpa rincian)
                </p>
              )}
            </div>
          </section>
        </>
      )}

      {mode === "bulan" && (
        <>
          {/* 1. Pilih bulan */}
          <section
            aria-label="Pilih bulan"
            className="rounded-kartu bg-white p-4 shadow-sm shadow-teal-gelap/5"
          >
            <div className="flex items-center gap-2">
              <TombolPanah
                arah="kiri"
                label="Bulan sebelumnya"
                mati={nomorBulan <= 1}
                onKlik={() => setBulan(geserBulan(bulan, -1, hariIni))}
              />
              <p
                aria-live="polite"
                className="flex min-h-11 min-w-0 flex-1 items-center justify-center gap-2 rounded-ikon bg-tinta px-3 text-sm font-bold text-white"
              >
                <span className="truncate">{namaBulanTahun(bulan)}</span>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                    statusBulan(bulan, hariIni) === "berjalan"
                      ? "bg-kuning text-teal-gelap"
                      : "bg-mint text-teal-gelap"
                  }`}
                >
                  {statusBulan(bulan, hariIni)}
                </span>
              </p>
              <TombolPanah
                arah="kanan"
                label="Bulan berikutnya"
                mati={nomorBulan >= nomorBulanIni}
                onKlik={() => setBulan(geserBulan(bulan, 1, hariIni))}
              />
            </div>
            <ul className="mt-3 grid grid-cols-6 gap-1.5">
              {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => {
                const aktif = n === nomorBulan;
                return (
                  <li key={n}>
                    <button
                      type="button"
                      aria-pressed={aktif}
                      disabled={n > nomorBulanIni}
                      onClick={() =>
                        setBulan(
                          awalBulan(
                            pindahBulan(bulan, Number(hariIni.slice(0, 4)), n, hariIni),
                          ),
                        )
                      }
                      aria-label={`${namaBulanTahun(`${hariIni.slice(0, 4)}-${String(n).padStart(2, "0")}-01`)}`}
                      className={`min-h-11 w-full rounded-[12px] text-xs font-bold disabled:opacity-40 ${aktif ? "bg-tinta text-white" : "bg-latar text-tinta"}`}
                    >
                      {namaBulanPendek(n)}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>

          {/* 2. Hero total */}
          <section
            aria-label={`Total belanja ${namaBulanTahun(bulan)}`}
            className="latar-hero rounded-hero p-4 text-white"
          >
            <p className="text-xs font-semibold text-mint">Total belanja tercatat</p>
            <p
              className={`mt-1 break-words font-bold leading-tight tracking-tight ${formatRupiah(totalBulan).length > 11 ? "text-3xl" : "text-4xl"}`}
            >
              {formatRupiah(totalBulan)}
            </p>
            <p className="mt-2 text-xs font-semibold text-white">
              {limitBulan > 0
                ? `${formatRupiah(totalBulan)} dari limit bulanan ${formatRupiah(limitBulan)} (${persenBulan}%)`
                : "Belum ada limit bulanan."}
            </p>
            {lainBulan > 0 && (
              <p className="mt-1 text-xs text-white">
                {teksPribadiLain(formatRupiah(lainBulan))}
              </p>
            )}
          </section>

          {/* 3. Per kelompok kantong */}
          {kelompok.map((g) => (
            <section
              key={g.judul}
              aria-label={`Kantong ${g.judul}`}
              className="rounded-kartu bg-white p-4 shadow-sm shadow-teal-gelap/5"
            >
              <h2 className="text-base font-extrabold text-tinta">{g.judul}</h2>
              <ul className="mt-3 space-y-4">
                {g.daftar.map((k) => {
                  const terpakai = perKantongBulan.get(k.id) ?? 0;
                  const b = bilahLaporan(terpakai, k.limit_bulanan);
                  return (
                    <li key={k.id}>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                        <span
                          aria-hidden="true"
                          className="grid h-8 w-8 shrink-0 place-items-center rounded-[11px] bg-mint text-teal-gelap"
                        >
                          <IkonKantong nama={k.nama} ukuran={18} />
                        </span>
                        {/* Nama minimal 8rem: kalau angkanya terlalu panjang,
                            angka turun ke baris berikutnya (rata kanan)
                            daripada memotong nama di tengah kata. */}
                        <p className="min-w-[8rem] flex-1 text-sm font-bold text-tinta">
                          {k.nama}
                        </p>
                        <p className="ml-auto text-right text-xs font-semibold text-tinta">
                          {formatRupiah(terpakai)}
                          <span className="text-teks-sekunder">
                            {" "}
                            / {formatRupiah(k.limit_bulanan)}
                          </span>
                        </p>
                      </div>
                      <div
                        role="img"
                        aria-label={`${k.nama}: terpakai ${formatRupiah(terpakai)} dari limit ${formatRupiah(k.limit_bulanan)}${b.lewat ? ", melebihi limit" : ""}`}
                        className="relative mt-2 h-2.5 overflow-hidden rounded-full bg-latar"
                      >
                        <div
                          className={`h-full rounded-full ${b.lewat ? "bg-coral" : "bg-hijau-ok"}`}
                          style={{ width: `${b.lebar}%` }}
                        />
                        <div
                          className="absolute inset-y-0 w-0.5 bg-teal-gelap/60"
                          style={{ left: `${b.penanda}%` }}
                        />
                      </div>
                      {b.lewat && (
                        <p className="mt-1 text-xs font-bold text-teks-coral">
                          Lewat limit {formatRupiah(terpakai - k.limit_bulanan)}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}

          {kelompok.length > 0 && (
            <p className="text-xs text-teks-sekunder">{CATATAN_ANGKA_KANTONG}</p>
          )}

          {kantong.length === 0 && (
            <p className="text-sm text-teks-sekunder">
              Belum ada kantong.{" "}
              <Link href="/kantong/kelola" className="font-semibold text-teal-tengah underline">
                Kelola kantong
              </Link>
            </p>
          )}
        </>
      )}
    </div>
  );
}
