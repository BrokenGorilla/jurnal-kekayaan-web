"use client";

// Tombol "Kelola" di halaman detail kantong + lembar bawah (bottom sheet)
// untuk mengganti nama, mengubah limit / jenis variabel, dan menghapus kantong.
//
// Memakai Server Action: ubahKantongSebagian (hanya kolom yang BERUBAH yang
// dikirim, dibandingkan dengan nilai saat lembar dibuka) dan hapusKantong
// (yang sudah ada). Pemeriksaan login, bentuk isian, dan penjagaan database
// (RLS) tetap di sisi server.
//
// Ikon: pengguna boleh memilih ikon sendiri (kolom `ikon`, migrasi 13). Pilihan
// "Otomatis" (nilai kosong, disimpan NULL) memilih ikon dari kata di nama
// kantong, jadi mengganti nama = mengganti ikon. Pratinjau ada di sebelah
// kiri judul lembar.

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { hapusKantong, ubahKantongSebagian } from "@/app/kantong/actions";
import IkonKantong from "@/components/IkonKantong";
import { kelasInput, kelasPesan, kelasTombol } from "@/components/gaya";
import { MAKS_NAMA } from "@/lib/konstanta";
import { DAFTAR_IKON } from "@/lib/tampilan";
import { kolomKantongBerubah, type NilaiKantong } from "@/lib/kantong";

export default function KelolaKantong({
  rumahTanggaId,
  kantong,
  jumlahTransaksi,
}: {
  rumahTanggaId: string;
  kantong: { id: string } & NilaiKantong;
  // null = gagal dimuat.
  jumlahTransaksi: number | null;
}) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const tombolRef = useRef<HTMLButtonElement>(null);
  const idJudul = useId();

  // Nilai saat lembar dibuka: pembanding untuk "kolom apa yang berubah".
  const [asal, setAsal] = useState<NilaiKantong>(kantong);
  const [nama, setNama] = useState(kantong.nama);
  const [limit, setLimit] = useState(String(kantong.limit_bulanan));
  const [variabel, setVariabel] = useState(kantong.variabel);
  // "" = otomatis dari nama.
  const [ikon, setIkon] = useState(kantong.ikon ?? "");
  const [yakinHapus, setYakinHapus] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [sibuk, mulaiProses] = useTransition();

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  function buka() {
    const nilai: NilaiKantong = {
      nama: kantong.nama,
      ikon: kantong.ikon,
      limit_bulanan: kantong.limit_bulanan,
      variabel: kantong.variabel,
    };
    setAsal(nilai);
    setNama(nilai.nama);
    setLimit(String(nilai.limit_bulanan));
    setVariabel(nilai.variabel);
    setIkon(nilai.ikon ?? "");
    setYakinHapus(false);
    setGalat(null);
    dialogRef.current?.showModal();
  }

  function tutup() {
    dialogRef.current?.close();
  }

  function setelahTutup() {
    setYakinHapus(false);
    setGalat(null);
    requestAnimationFrame(() => tombolRef.current?.focus());
  }

  const berubah = kolomKantongBerubah(asal, {
    nama,
    limit_bulanan: limit,
    variabel,
    ikon,
  });
  const adaPerubahan = Object.keys(berubah).length > 0;

  function simpan() {
    if (!adaPerubahan) {
      setGalat("Tidak ada yang diubah.");
      return;
    }
    // Hanya kolom yang berbeda dari nilai saat lembar dibuka yang dikirim.
    const fd = new FormData();
    fd.set("rt", rumahTanggaId);
    fd.set("kantong_id", kantong.id);
    for (const [kolom, nilai] of Object.entries(berubah)) fd.set(kolom, nilai);
    setGalat(null);
    mulaiProses(async () => {
      try {
        const hasil = await ubahKantongSebagian({}, fd);
        if (hasil.galat) {
          setGalat(hasil.galat);
          return;
        }
        setToast("Perubahan disimpan.");
        tutup();
      } catch {
        setGalat("Terjadi masalah. Coba lagi beberapa saat lagi.");
      }
    });
  }

  function hapus() {
    // Ketukan pertama hanya meminta konfirmasi; ketukan kedua menghapus.
    if (!yakinHapus) {
      setYakinHapus(true);
      return;
    }
    const fd = new FormData();
    fd.set("rt", rumahTanggaId);
    fd.set("kantong_id", kantong.id);
    setGalat(null);
    mulaiProses(async () => {
      try {
        const hasil = await hapusKantong({}, fd);
        if (hasil.galat) {
          setGalat(hasil.galat);
          setYakinHapus(false);
          return;
        }
        router.replace(`/kantong?rt=${rumahTanggaId}`);
      } catch {
        setGalat("Terjadi masalah. Coba lagi beberapa saat lagi.");
        setYakinHapus(false);
      }
    });
  }

  return (
    <>
      <button
        ref={tombolRef}
        type="button"
        onClick={buka}
        aria-haspopup="dialog"
        className="flex min-h-11 shrink-0 items-center rounded-tombol bg-white px-5 text-sm font-bold text-teal-tengah shadow-sm shadow-teal-gelap/5"
      >
        Kelola
      </button>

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
          if (e.target === dialogRef.current) tutup();
        }}
      >
        <div className="px-5 pb-6 pt-2">
          <div
            aria-hidden="true"
            className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-garis-isian/50"
          />
          <div className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="grid h-11 w-11 shrink-0 place-items-center rounded-ikon bg-mint text-teal-gelap"
            >
              <IkonKantong nama={nama} ikon={ikon || null} />
            </span>
            <h2
              id={idJudul}
              className="min-w-0 flex-1 break-words text-lg font-extrabold text-tinta"
            >
              Kelola kantong
            </h2>
            <button
              type="button"
              onClick={tutup}
              aria-label="Tutup kelola kantong"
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

          <div className="mt-4 space-y-3">
            <div>
              <label htmlFor={idJudul + "-nama"} className="text-sm font-semibold text-tinta">
                Nama kantong
              </label>
              <input
                id={idJudul + "-nama"}
                value={nama}
                maxLength={MAKS_NAMA}
                disabled={sibuk}
                onChange={(e) => setNama(e.target.value)}
                className={kelasInput + " mt-1"}
              />
            </div>
            <fieldset className="min-w-0">
              <legend className="text-sm font-semibold text-tinta">Ikon</legend>
              <div className="mt-1 grid grid-cols-4 gap-2">
                {[{ kunci: "", label: "Otomatis" }, ...DAFTAR_IKON].map((i) => (
                  <label key={i.kunci || "otomatis"} className="relative">
                    <input
                      type="radio"
                      name={idJudul + "-ikon"}
                      value={i.kunci}
                      checked={ikon === i.kunci}
                      disabled={sibuk}
                      onChange={() => setIkon(i.kunci)}
                      className="peer sr-only"
                    />
                    <span className="flex min-h-16 flex-col items-center justify-center gap-1 rounded-tombol bg-latar px-1 py-1.5 text-center text-[11px] font-semibold text-tinta peer-checked:bg-mint peer-checked:ring-2 peer-checked:ring-teal-tengah peer-focus-visible:ring-2 peer-focus-visible:ring-teal-tengah">
                      <IkonKantong nama={nama} ikon={i.kunci || null} ukuran={22} />
                      {i.label}
                    </span>
                  </label>
                ))}
              </div>
              <p className="mt-1 text-xs text-teks-sekunder">
                “Otomatis” memilih ikon dari kata di nama (mis. “makan”,
                “transport”, “listrik”), jadi mengganti nama juga mengganti
                ikon. Pilihan lain mengunci ikon, apa pun namanya.
              </p>
            </fieldset>
            <div>
              <label htmlFor={idJudul + "-limit"} className="text-sm font-semibold text-tinta">
                Limit bulanan (Rupiah)
              </label>
              <input
                id={idJudul + "-limit"}
                inputMode="numeric"
                value={limit}
                maxLength={16}
                disabled={sibuk}
                onChange={(e) => setLimit(e.target.value)}
                className={kelasInput + " mt-1"}
              />
              <p className="mt-1 text-xs text-teks-sekunder">
                Angka bulat saja, tanpa koma.
              </p>
            </div>
            <label
              htmlFor={idJudul + "-variabel"}
              className="flex min-h-11 items-start gap-3 py-1 text-sm"
            >
              <input
                id={idJudul + "-variabel"}
                type="checkbox"
                checked={variabel}
                disabled={sibuk}
                onChange={(e) => setVariabel(e.target.checked)}
                className="mt-0.5 h-6 w-6 shrink-0 accent-teal-tengah"
              />
              <span>
                <span className="font-semibold text-tinta">Kantong variabel</span>
                <span className="block text-xs text-teks-sekunder">
                  Untuk pengeluaran yang naik-turun tiap hari (makan,
                  transportasi, hiburan). Limit harian dan mingguan dihitung
                  otomatis dari limit bulanan.
                </span>
              </span>
            </label>
          </div>

          {galat && (
            <p role="alert" className={kelasPesan.galat + " mt-3"}>
              {galat}
            </p>
          )}

          <button
            type="button"
            disabled={sibuk || !adaPerubahan}
            onClick={simpan}
            className={kelasTombol.utama + " mt-4"}
          >
            {sibuk ? "Memproses..." : "Simpan perubahan"}
          </button>

          {/* Hapus (dua ketukan). Peringatan jumlah transaksi selalu terlihat. */}
          <div className="mt-6 rounded-kartu bg-coral-pucat p-3.5">
            <p className="text-sm font-bold text-teks-coral">Hapus kantong ini</p>
            <div className="mt-2 space-y-2">
              {jumlahTransaksi === null ? (
                <p role="alert" className={kelasPesan.peringatan}>
                  Peringatan: semua transaksi di kantong ini ikut terhapus
                  permanen. (Jumlahnya gagal dimuat.)
                </p>
              ) : jumlahTransaksi > 0 ? (
                <p role="alert" className={kelasPesan.peringatan}>
                  Peringatan: kantong ini berisi {jumlahTransaksi} transaksi.
                  Semuanya ikut terhapus permanen, dan angka pemakaian di
                  Beranda ikut berkurang.
                </p>
              ) : (
                <p className="text-sm text-teks-sekunder">
                  Kantong ini belum punya transaksi.
                </p>
              )}
              <p className="text-sm text-tinta">
                Kantong “{kantong.nama}” akan dihapus dan tidak bisa
                dikembalikan.
              </p>
            </div>
            <button
              type="button"
              disabled={sibuk}
              onClick={hapus}
              className={kelasTombol.bahaya + " mt-3 bg-white"}
            >
              {yakinHapus
                ? "Yakin? Ketuk sekali lagi untuk menghapus"
                : "Hapus kantong"}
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
        </div>
      </dialog>
    </>
  );
}
