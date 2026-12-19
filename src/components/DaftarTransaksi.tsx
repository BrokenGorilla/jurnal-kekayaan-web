"use client";

// Daftar transaksi yang SETIAP barisnya bisa diketuk. Mengetuk baris membuka
// lembar bawah (bottom sheet) berisi rincian dan aksi: pindah kantong, ubah
// tanggal, ubah jumlah/catatan, dan hapus (dua ketukan).
//
// Dipakai di Beranda ("Transaksi terbaru") dan di Laporan (transaksi per
// hari). Semua aksi memakai Server Action yang SUDAH ADA
// (src/app/transaksi/actions.ts), jadi pemeriksaan login, bentuk isian, dan
// penjagaan database (RLS, kunci gabungan, aturan tanggal/jumlah) tetap sama.
//
// Lembar memakai elemen <dialog> bawaan browser: tombol Esc, jebakan fokus
// keyboard, dan latar gelap sudah ditangani browser. Fokus dikembalikan ke
// baris yang tadi diketuk saat lembar ditutup (dan ke daftar bila barisnya
// sudah hilang, mis. setelah dihapus).

import { useEffect, useId, useMemo, useRef, useState, useTransition } from "react";
import { bacaPemakaianBulan } from "@/app/laporan/actions";
import { hapusTransaksi, ubahTransaksi } from "@/app/transaksi/actions";
import IkonKantong from "@/components/IkonKantong";
import { kelasInput, kelasPesan, kelasTombol } from "@/components/gaya";
import { formatJam, formatRupiah, formatTanggal } from "@/lib/format";
import { MAKS_CATATAN, TANGGAL_PALING_AWAL } from "@/lib/konstanta";
import {
  LABEL_PRIBADI,
  PERINGATAN_UBAH_PRIBADI,
  PETUNJUK_PRIBADI,
} from "@/lib/pribadi";
import { kolomYangBerubah, type NilaiTransaksi } from "@/lib/transaksi";
import {
  bulanLengkap,
  namaBulanTahun,
  totalPerKantong,
  akhirBulan,
  awalBulan,
  type BarisHarian,
} from "@/lib/laporan";

export type DataTransaksiLembar = {
  id: string;
  kantong_id: string;
  jumlah: number;
  catatan: string | null;
  // Tanggal kalender (tanpa jam), "2026-12-19".
  tanggal: string;
  // Saat transaksi DICATAT (bukan saat belanja); satu-satunya jam yang ada.
  dibuat_pada: string;
  // Nama yang ditampilkan: "budi (Anda)", "mantan anggota", dst.
  pencatat: string;
  // Transaksi pribadi. Database hanya mengirim baris pribadi kepada
  // pencatatnya, jadi di sini `pribadi: true` selalu berarti "milik Anda".
  pribadi: boolean;
  // Apakah pengguna yang login adalah pencatatnya (hanya pencatat yang boleh
  // mengubah penanda pribadi; database juga menolak yang lain).
  milikku: boolean;
};

export type KantongLembar = {
  id: string;
  nama: string;
  limit_bulanan: number;
};

type Pemakaian =
  | { status: "memuat" }
  | { status: "siap"; data: Record<string, number> }
  | { status: "galat"; pesan: string };

export default function DaftarTransaksi({
  transaksi,
  kantong,
  rumahTanggaId,
  hariIni,
  gaya = "terang",
  maksTampil,
  kosong,
  pemakaianLokal,
  namaDaftar,
}: {
  transaksi: DataTransaksiLembar[];
  kantong: KantongLembar[];
  rumahTanggaId: string;
  hariIni: string;
  // "terang" = kartu putih (Beranda); "gelap" = di dalam kartu teal (Laporan).
  gaya?: "terang" | "gelap";
  // Hanya tampilkan sekian baris pertama (sisanya diberi catatan).
  maksTampil?: number;
  // Tulisan bila daftar kosong.
  kosong?: string;
  // Data yang sudah dimuat halaman (Laporan): dipakai untuk menghitung
  // pemakaian bulan tanpa meminta ke server lagi.
  pemakaianLokal?: { baris: BarisHarian[]; dataMulai: string };
  // Nama daftar untuk pembaca layar.
  namaDaftar: string;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const daftarRef = useRef<HTMLUListElement>(null);
  const barisAsalRef = useRef<HTMLElement | null>(null);
  const cacheBulan = useRef(new Map<string, Record<string, number>>());
  const idJudul = useId();

  const [idDipilih, setIdDipilih] = useState<string | null>(null);
  // Nilai transaksi SAAT LEMBAR DIBUKA. Hanya kolom yang berbeda dari ini yang
  // dikirim ke server, jadi perubahan orang lain pada kolom lain (selagi lembar
  // terbuka) tidak tertimpa.
  const [asal, setAsal] = useState<NilaiTransaksi | null>(null);
  const [pemakaianJauh, setPemakaianJauh] = useState<{
    kunci: string;
    hasil: Pemakaian;
  } | null>(null);
  const [kantongBaru, setKantongBaru] = useState("");
  const [tanggalBaru, setTanggalBaru] = useState("");
  const [jumlahBaru, setJumlahBaru] = useState("");
  const [catatanBaru, setCatatanBaru] = useState("");
  const [pribadiBaru, setPribadiBaru] = useState(false);
  const [yakinHapus, setYakinHapus] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [sibuk, mulaiProses] = useTransition();

  const t = transaksi.find((x) => x.id === idDipilih) ?? null;
  const namaKantong = useMemo(
    () => new Map(kantong.map((k) => [k.id, k] as const)),
    [kantong],
  );

  // Toast hilang sendiri.
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  // Bila transaksi yang sedang dibuka lenyap dari data (dihapus orang lain,
  // atau berpindah ke daftar lain), tutup lembarnya.
  useEffect(() => {
    if (idDipilih && !t && dialogRef.current?.open) dialogRef.current.close();
  }, [idDipilih, t]);

  function kunciBulan(tanggal: string) {
    return `${rumahTanggaId}|${tanggal.slice(0, 7)}`;
  }

  // Pemakaian kantong pada bulan sebuah transaksi: dari data halaman kalau
  // bulannya lengkap di sana, selain itu dari server (hanya membaca).
  const pemakaian: Pemakaian | null = useMemo(() => {
    if (!t) return null;
    if (pemakaianLokal && bulanLengkap(pemakaianLokal.dataMulai, t.tanggal)) {
      const per = totalPerKantong(
        pemakaianLokal.baris,
        awalBulan(t.tanggal),
        akhirBulan(t.tanggal),
      );
      return { status: "siap", data: Object.fromEntries(per) };
    }
    if (pemakaianJauh && pemakaianJauh.kunci === kunciBulan(t.tanggal)) {
      return pemakaianJauh.hasil;
    }
    return { status: "memuat" };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t, pemakaianLokal, pemakaianJauh]);

  function muatPemakaianJauh(tanggal: string) {
    if (pemakaianLokal && bulanLengkap(pemakaianLokal.dataMulai, tanggal)) return;
    const kunci = kunciBulan(tanggal);
    const simpan = cacheBulan.current.get(kunci);
    if (simpan) {
      setPemakaianJauh({ kunci, hasil: { status: "siap", data: simpan } });
      return;
    }
    setPemakaianJauh({ kunci, hasil: { status: "memuat" } });
    bacaPemakaianBulan(rumahTanggaId, tanggal)
      .then((h) => {
        if (h.data) cacheBulan.current.set(kunci, h.data);
        setPemakaianJauh({
          kunci,
          hasil: h.data
            ? { status: "siap", data: h.data }
            : { status: "galat", pesan: h.galat ?? "Gagal memuat." },
        });
      })
      .catch(() =>
        setPemakaianJauh({
          kunci,
          hasil: { status: "galat", pesan: "Pemakaian bulan itu gagal dimuat." },
        }),
      );
  }

  function buka(x: DataTransaksiLembar, elemen: HTMLElement) {
    barisAsalRef.current = elemen;
    setIdDipilih(x.id);
    setAsal({
      kantong_id: x.kantong_id,
      jumlah: x.jumlah,
      catatan: x.catatan,
      tanggal: x.tanggal,
      pribadi: x.pribadi,
    });
    setPribadiBaru(x.pribadi);
    setKantongBaru(x.kantong_id);
    setTanggalBaru(x.tanggal);
    setJumlahBaru(String(x.jumlah));
    setCatatanBaru(x.catatan ?? "");
    setYakinHapus(false);
    setGalat(null);
    muatPemakaianJauh(x.tanggal);
    dialogRef.current?.showModal();
  }

  function tutup() {
    dialogRef.current?.close();
  }

  // Dipanggil browser setiap kali lembar tertutup (tombol, Esc, latar gelap).
  function setelahTutup() {
    setIdDipilih(null);
    setYakinHapus(false);
    setGalat(null);
    const asal = barisAsalRef.current;
    barisAsalRef.current = null;
    // Kembalikan fokus ke baris asal; kalau barisnya sudah tidak ada,
    // ke daftar itu sendiri.
    requestAnimationFrame(() => {
      if (asal && asal.isConnected) asal.focus();
      else daftarRef.current?.focus();
    });
  }

  // Menyimpan perubahan lewat Server Action yang sudah ada. Yang dikirim
  // HANYA kolom yang berbeda dari nilai saat lembar dibuka (`asal`); kolom
  // lain tidak dikirim, jadi server tidak menyentuhnya.
  function simpan(
    pilihan: Partial<{
      kantong_id: string;
      tanggal: string;
      jumlah: string;
      catatan: string;
      pribadi: boolean;
    }>,
    pesanBerhasil: string,
  ) {
    if (!t || !asal) return;
    // Mulai dari nilai asal, timpa dengan pilihan pengguna, lalu ambil yang
    // benar-benar berbeda dari asal.
    const berubah = kolomYangBerubah(asal, {
      kantong_id: pilihan.kantong_id ?? asal.kantong_id,
      jumlah: pilihan.jumlah ?? String(asal.jumlah),
      catatan: pilihan.catatan ?? asal.catatan ?? "",
      tanggal: pilihan.tanggal ?? asal.tanggal,
      pribadi: pilihan.pribadi ?? asal.pribadi,
    });
    if (Object.keys(berubah).length === 0) {
      setGalat("Tidak ada yang diubah.");
      return;
    }
    const fd = new FormData();
    fd.set("rt", rumahTanggaId);
    fd.set("transaksi_id", t.id);
    for (const [kolom, nilai] of Object.entries(berubah)) fd.set(kolom, nilai);
    setGalat(null);
    mulaiProses(async () => {
      try {
        const hasil = await ubahTransaksi({}, fd);
        if (hasil.galat) {
          setGalat(hasil.galat);
          return;
        }
        cacheBulan.current.clear();
        setToast(pesanBerhasil);
        tutup();
      } catch {
        setGalat("Terjadi masalah. Coba lagi beberapa saat lagi.");
      }
    });
  }

  function hapus() {
    if (!t) return;
    // Ketukan pertama hanya meminta konfirmasi; ketukan kedua menghapus.
    if (!yakinHapus) {
      setYakinHapus(true);
      return;
    }
    const fd = new FormData();
    fd.set("rt", rumahTanggaId);
    fd.set("transaksi_id", t.id);
    setGalat(null);
    mulaiProses(async () => {
      try {
        const hasil = await hapusTransaksi({}, fd);
        if (hasil.galat) {
          setGalat(hasil.galat);
          setYakinHapus(false);
          return;
        }
        cacheBulan.current.clear();
        setToast("Transaksi dihapus.");
        tutup();
      } catch {
        setGalat("Terjadi masalah. Coba lagi beberapa saat lagi.");
        setYakinHapus(false);
      }
    });
  }

  const gelap = gaya === "gelap";
  const tampil = maksTampil ? transaksi.slice(0, maksTampil) : transaksi;
  const sisa = transaksi.length - tampil.length;

  const kantongTransaksi = t ? namaKantong.get(t.kantong_id) : undefined;
  const tanggalSah =
    tanggalBaru !== "" &&
    tanggalBaru >= TANGGAL_PALING_AWAL &&
    tanggalBaru <= hariIni;
  const pindahBulanBaru = t && tanggalSah && tanggalBaru.slice(0, 7) !== t.tanggal.slice(0, 7);
  const kantongTujuan = namaKantong.get(kantongBaru);

  return (
    <>
      {tampil.length === 0 ? (
        <p
          className={`text-sm ${gelap ? "text-white" : "text-teks-sekunder"}`}
        >
          {kosong ?? "Belum ada transaksi."}
        </p>
      ) : (
        <ul
          ref={daftarRef}
          tabIndex={-1}
          aria-label={namaDaftar}
          className={
            gelap
              ? "space-y-1 outline-none"
              : "divide-y divide-latar overflow-hidden rounded-kartu bg-white shadow-sm shadow-teal-gelap/5 outline-none"
          }
        >
          {tampil.map((x) => {
            const k = namaKantong.get(x.kantong_id);
            const nama = k?.nama ?? "Kantong";
            const judul = x.catatan ?? nama;
            return (
              <li key={x.id}>
                <button
                  type="button"
                  onClick={(e) => buka(x, e.currentTarget)}
                  aria-haspopup="dialog"
                  aria-label={`${judul}, ${nama}, ${formatRupiah(x.jumlah)}, ${formatTanggal(x.tanggal)}${x.pribadi ? ", transaksi pribadi" : ""}. Ketuk untuk membuka rincian.`}
                  className={
                    gelap
                      ? "flex min-h-14 w-full items-center gap-3 rounded-tombol px-1 py-2 text-left active:bg-white/10"
                      : "flex min-h-[68px] w-full items-start gap-3 p-4 text-left active:bg-latar"
                  }
                >
                  <span
                    aria-hidden="true"
                    className={
                      gelap
                        ? "grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[12px] bg-white/12 text-white"
                        : "grid h-10 w-10 shrink-0 place-items-center rounded-ikon bg-mint text-teal-gelap"
                    }
                  >
                    <IkonKantong nama={nama} ukuran={gelap ? 18 : 24} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span
                      className={`block break-words font-bold ${gelap ? "text-sm text-white" : "text-tinta"}`}
                    >
                      {gelap ? judul : nama}
                    </span>
                    {gelap ? (
                      (x.catatan || x.pribadi) && (
                        <span className="block break-words text-xs text-mint">
                          {x.catatan ? nama : ""}
                          {x.pribadi && (x.catatan ? " · " : "")}
                          {x.pribadi && LABEL_PRIBADI}
                        </span>
                      )
                    ) : (
                      <>
                        {x.catatan && (
                          <span className="block break-words text-sm text-tinta">
                            {x.catatan}
                          </span>
                        )}
                        <span className="mt-0.5 block break-words text-xs text-teks-sekunder">
                          {formatTanggal(x.tanggal)} · dicatat oleh {x.pencatat}
                          {x.pribadi && (
                            <span className="ml-1.5 rounded-full bg-latar px-2 py-0.5 text-[10px] font-extrabold text-teal-gelap">
                              {LABEL_PRIBADI}
                            </span>
                          )}
                        </span>
                      </>
                    )}
                  </span>
                  <span
                    className={`shrink-0 text-right font-bold ${gelap ? "text-sm text-white" : "text-tinta"}`}
                  >
                    {gelap ? "-" : ""}
                    {formatRupiah(x.jumlah)}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {sisa > 0 && (
        <p className={`mt-2 text-xs ${gelap ? "text-white" : "text-teks-sekunder"}`}>
          dan {sisa} transaksi lainnya di tanggal ini.
        </p>
      )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed inset-x-0 bottom-28 z-40 mx-auto w-fit max-w-[calc(100%-2rem)] rounded-tombol bg-teal-gelap px-4 py-3 text-sm font-semibold text-white shadow-lg"
        >
          {toast}
        </div>
      )}

      <dialog
        ref={dialogRef}
        aria-labelledby={idJudul}
        className="lembar"
        onClose={setelahTutup}
        onClick={(e) => {
          // Ketuk di luar isi lembar (latar gelap) = tutup.
          if (e.target === dialogRef.current) tutup();
        }}
      >
        {t && (
          <div className="px-5 pb-6 pt-2">
            <div
              aria-hidden="true"
              className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-garis-isian/50"
            />
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <h2
                  id={idJudul}
                  className="break-words text-lg font-extrabold leading-snug text-tinta"
                >
                  {t.catatan ?? kantongTransaksi?.nama ?? "Transaksi"}
                </h2>
                <p className="mt-0.5 break-words text-xs text-teks-sekunder">
                  {formatTanggal(t.tanggal)} · dicatat pukul{" "}
                  {formatJam(t.dibuat_pada)} · oleh {t.pencatat}
                  {t.pribadi && ` · ${LABEL_PRIBADI}`}
                </p>
              </div>
              <button
                type="button"
                onClick={tutup}
                aria-label="Tutup rincian transaksi"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-tombol bg-latar text-tinta"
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
                >
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>

            <p className="mt-3 text-[30px] font-extrabold leading-tight text-tinta">
              {formatRupiah(t.jumlah)}
            </p>

            {/* 3. Masuk ke */}
            <div className="mt-4 rounded-kartu bg-latar p-3.5">
              <p className="text-xs font-semibold text-teks-sekunder">Masuk ke</p>
              <div className="mt-1.5 flex items-center gap-3">
                <span
                  aria-hidden="true"
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-ikon bg-mint text-teal-gelap"
                >
                  <IkonKantong nama={kantongTransaksi?.nama ?? ""} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="break-words font-bold text-tinta">
                    {kantongTransaksi?.nama ?? "Kantong"}
                  </p>
                  <p className="text-xs text-teks-sekunder">
                    {pemakaian?.status === "siap" && kantongTransaksi
                      ? `${namaBulanTahun(t.tanggal)}: ${formatRupiah(pemakaian.data[t.kantong_id] ?? 0)} dari ${formatRupiah(kantongTransaksi.limit_bulanan)}`
                      : pemakaian?.status === "galat"
                        ? "Pemakaian bulan itu gagal dimuat."
                        : "Memuat pemakaian bulan itu…"}
                  </p>
                </div>
              </div>
            </div>

            {galat && (
              <p role="alert" className={kelasPesan.galat + " mt-4"}>
                {galat}
              </p>
            )}

            {/* 4. Pindahkan ke */}
            <section className="mt-5" aria-label="Pindahkan ke kantong lain">
              <h3 className="text-sm font-bold text-tinta">Pindahkan ke</h3>
              <ul className="mt-2 grid grid-cols-2 gap-2">
                {kantong.map((k) => {
                  const aktif = k.id === kantongBaru;
                  return (
                    <li key={k.id}>
                      <button
                        type="button"
                        aria-pressed={aktif}
                        disabled={sibuk}
                        onClick={() => setKantongBaru(k.id)}
                        className={`flex min-h-12 w-full items-center gap-2 rounded-tombol px-3 py-2 text-left text-sm font-semibold ${aktif ? "bg-teal-gelap text-white" : "bg-latar text-tinta"}`}
                      >
                        <span aria-hidden="true" className="shrink-0">
                          <IkonKantong nama={k.nama} ukuran={18} />
                        </span>
                        <span className="min-w-0 break-words leading-tight">
                          {k.nama}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              <button
                type="button"
                disabled={sibuk || kantongBaru === (asal?.kantong_id ?? t.kantong_id)}
                onClick={() =>
                  simpan(
                    { kantong_id: kantongBaru },
                    `Dipindah ke ${kantongTujuan?.nama ?? "kantong lain"}.`,
                  )
                }
                className={kelasTombol.utama + " mt-3"}
              >
                {kantongBaru === (asal?.kantong_id ?? t.kantong_id)
                  ? "Pilih kantong tujuan"
                  : `Pindah ke ${kantongTujuan?.nama ?? "kantong ini"}`}
              </button>
            </section>

            {/* 5. Ubah tanggal */}
            <div className="mt-5">
              <label htmlFor={idJudul + "-tgl"} className="text-sm font-bold text-tinta">
                Ubah tanggal
              </label>
              <input
                id={idJudul + "-tgl"}
                type="date"
                value={tanggalBaru}
                min={TANGGAL_PALING_AWAL}
                max={hariIni}
                disabled={sibuk}
                onChange={(e) => setTanggalBaru(e.target.value)}
                className={kelasInput + " mt-2"}
              />
              {pindahBulanBaru && (
                <p className="mt-2 text-xs text-teks-sekunder">
                  Transaksi akan pindah ke laporan {namaBulanTahun(tanggalBaru)}.
                </p>
              )}
              <button
                type="button"
                disabled={sibuk || !tanggalSah || tanggalBaru === (asal?.tanggal ?? t.tanggal)}
                onClick={() =>
                  simpan(
                    { tanggal: tanggalBaru },
                    `Tanggal diubah ke ${formatTanggal(tanggalBaru)}.`,
                  )
                }
                className={kelasTombol.sekunder + " mt-3"}
              >
                Simpan tanggal
              </button>
            </div>

            {/* Jumlah dan catatan (ada sejak Tahap 3, tetap bisa diubah) */}
            <details className="mt-5 rounded-tombol bg-latar p-3.5">
              <summary className="flex min-h-11 cursor-pointer items-center text-sm font-bold text-tinta">
                Ubah jumlah dan catatan
              </summary>
              <div className="mt-2 space-y-3">
                <div>
                  <label
                    htmlFor={idJudul + "-jml"}
                    className="text-sm font-semibold text-tinta"
                  >
                    Jumlah (Rupiah)
                  </label>
                  <input
                    id={idJudul + "-jml"}
                    inputMode="numeric"
                    value={jumlahBaru}
                    maxLength={16}
                    disabled={sibuk}
                    onChange={(e) => setJumlahBaru(e.target.value)}
                    className={kelasInput + " mt-1"}
                  />
                </div>
                <div>
                  <label
                    htmlFor={idJudul + "-ctt"}
                    className="text-sm font-semibold text-tinta"
                  >
                    Catatan (boleh dikosongkan)
                  </label>
                  <input
                    id={idJudul + "-ctt"}
                    value={catatanBaru}
                    maxLength={MAKS_CATATAN}
                    disabled={sibuk}
                    onChange={(e) => setCatatanBaru(e.target.value)}
                    className={kelasInput + " mt-1"}
                  />
                </div>
                <button
                  type="button"
                  disabled={
                    sibuk ||
                    (jumlahBaru.trim() === String(asal?.jumlah ?? t.jumlah) &&
                      catatanBaru.trim() === (asal?.catatan ?? t.catatan ?? ""))
                  }
                  onClick={() =>
                    simpan(
                      { jumlah: jumlahBaru, catatan: catatanBaru },
                      "Perubahan disimpan.",
                    )
                  }
                  className={kelasTombol.sekunderDiLatar}
                >
                  Simpan jumlah dan catatan
                </button>
              </div>
            </details>

            {/* Pribadi: hanya pencatatnya yang boleh membalik penanda ini. */}
            {t.milikku && (
              <section
                className="mt-5 rounded-tombol bg-latar p-3.5"
                aria-label="Transaksi pribadi"
              >
                <h3 className="text-sm font-bold text-tinta">Transaksi pribadi</h3>
                <p className="mt-1 text-xs text-teks-sekunder">{PETUNJUK_PRIBADI}</p>
                <button
                  type="button"
                  aria-pressed={pribadiBaru}
                  disabled={sibuk}
                  onClick={() => setPribadiBaru((p) => !p)}
                  className={`mt-3 flex min-h-12 w-full items-center justify-between gap-2 rounded-tombol px-3 py-2 text-left text-sm font-semibold ${pribadiBaru ? "bg-teal-gelap text-white" : "bg-white text-tinta"}`}
                >
                  <span>{pribadiBaru ? "Pribadi" : "Bersama"}</span>
                  <span aria-hidden="true" className="text-xs">
                    {pribadiBaru ? "ketuk untuk jadikan bersama" : "ketuk untuk jadikan pribadi"}
                  </span>
                </button>
                {pribadiBaru !== (asal?.pribadi ?? t.pribadi) && (
                  <p className="mt-2 text-xs text-teks-sekunder">
                    {PERINGATAN_UBAH_PRIBADI}
                  </p>
                )}
                <button
                  type="button"
                  disabled={sibuk || pribadiBaru === (asal?.pribadi ?? t.pribadi)}
                  onClick={() =>
                    simpan(
                      { pribadi: pribadiBaru },
                      pribadiBaru
                        ? "Transaksi dijadikan pribadi."
                        : "Transaksi dijadikan bersama.",
                    )
                  }
                  className={kelasTombol.sekunderDiLatar + " mt-3"}
                >
                  Simpan pilihan ini
                </button>
              </section>
            )}

            {/* 6. Hapus (dua ketukan) */}
            <button
              type="button"
              disabled={sibuk}
              onClick={hapus}
              className={kelasTombol.bahaya + " mt-5"}
            >
              {yakinHapus
                ? "Yakin? Ketuk sekali lagi untuk menghapus"
                : "Hapus transaksi"}
            </button>
            {yakinHapus && (
              <button
                type="button"
                onClick={() => setYakinHapus(false)}
                className="mt-2 flex min-h-11 w-full items-center justify-center text-sm font-semibold text-teks-sekunder"
              >
                Batal hapus
              </button>
            )}
          </div>
        )}
      </dialog>
    </>
  );
}
