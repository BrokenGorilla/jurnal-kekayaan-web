"use client";

// Kartu "Impor dari Google Sheet". Alurnya: login Google -> pilih file ->
// baca tab Transaksi -> TINJAU (belum ada yang disimpan) -> impor.
// Tidak tampil bila nilai Google belum diisi (lihat lib/google.ts).

import { useEffect, useState } from "react";
import { imporBaris } from "@/app/kotak-masuk/actions";
import { kelasInput, kelasKartu, kelasPesan, kelasTombol } from "@/components/gaya";
import { formatRupiah, formatTanggal } from "@/lib/format";
import { bacaTab, konfigGoogle, mintaToken, pilihSheet, siapkanGoogle } from "@/lib/google";
import {
  bacaSheetTransaksi,
  bagiKelompok,
  type AlasanDilewati,
  type NilaiSel,
} from "@/lib/sheet";

const TEKS_DILEWATI: Record<AlasanDilewati, string> = {
  bukan_pengeluaran: "bukan pengeluaran",
  duplikat: "duplikat",
  id_tidak_valid: "ID Pesan kosong atau tidak valid",
  tanggal_tidak_valid: "tanggal tidak valid",
  sebelum_tanggal_mulai: "sebelum tanggal mulai",
  nominal_tidak_valid: "nominal tidak valid",
};

const konfig = konfigGoogle();

export default function ImporGoogle({
  rt,
  hariIni,
  kantong,
}: {
  rt: string;
  hariIni: string;
  kantong: { id: string; nama: string }[];
}) {
  const [siap, setSiap] = useState(false);
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);
  const [sukses, setSukses] = useState<string | null>(null);
  const [berkas, setBerkas] = useState<{ nama: string; nilai: NilaiSel[][] } | null>(null);
  // Bawaan: awal bulan ini, supaya riwayat lama tidak ikut membanjiri.
  const [mulai, setMulai] = useState(`${hariIni.slice(0, 8)}01`);

  useEffect(() => {
    if (!konfig) return;
    siapkanGoogle().then(
      () => setSiap(true),
      (e: Error) => setGalat(e.message),
    );
  }, []);

  if (!konfig) return null;

  async function pilih() {
    setGalat(null);
    setSukses(null);
    setSibuk(true);
    try {
      const token = await mintaToken(konfig!);
      const file = await pilihSheet(konfig!, token);
      if (file) setBerkas({ nama: file.name, nilai: await bacaTab(token, file.id) });
    } catch (e) {
      setGalat(e instanceof Error ? e.message : "Terjadi masalah dengan Google.");
    } finally {
      setSibuk(false);
    }
  }

  const hasil = berkas
    ? bacaSheetTransaksi(berkas.nilai, { hariIni, mulaiDari: mulai, kantong })
    : null;
  const baris = hasil && "baris" in hasil ? hasil.baris : [];

  async function impor() {
    setGalat(null);
    setSibuk(true);
    let keTransaksi = 0;
    let keKotak = 0;
    let dilewati = 0;
    try {
      for (const kelompok of bagiKelompok(baris)) {
        const h = await imporBaris(rt, kelompok);
        if ("galat" in h) {
          const sudah = keTransaksi + keKotak;
          setGalat(sudah > 0 ? `${sudah} transaksi sudah masuk, lalu berhenti: ${h.galat}` : h.galat);
          return;
        }
        keTransaksi += h.keTransaksi;
        keKotak += h.keKotakMasuk;
        dilewati += h.dilewati;
      }
      setSukses(
        `Selesai: ${keTransaksi} masuk ke kantong, ${keKotak} ke kotak masuk, ${dilewati} sudah pernah diimpor.`,
      );
      setBerkas(null);
    } catch {
      setGalat("Impor terputus. Coba lagi; yang sudah masuk tidak akan digandakan.");
    } finally {
      setSibuk(false);
    }
  }

  const langsung = baris.filter((b) => b.kantong_id !== null).length;

  return (
    <div className={kelasKartu + " space-y-3"}>
      <h2 className="text-lg font-bold">Impor dari Google Sheet</h2>
      <p className="text-sm text-teks-sekunder">
        Membaca tab “Transaksi” dari file yang Anda pilih. Tidak ada yang
        disimpan sebelum Anda meninjaunya.
      </p>

      {galat && (
        <p role="alert" className={kelasPesan.galat}>
          {galat}
        </p>
      )}
      {sukses && (
        <p role="status" className={kelasPesan.sukses}>
          {sukses}
        </p>
      )}

      {berkas && hasil && (
        <div className="space-y-3 rounded-tombol bg-latar p-3 text-sm">
          <p className="break-words font-semibold">{berkas.nama}</p>
          <label className="block">
            <span className="mb-1.5 block font-semibold">Impor transaksi sejak</span>
            <input
              type="date"
              value={mulai}
              max={hariIni}
              onChange={(e) => setMulai(e.target.value)}
              className={kelasInput}
            />
          </label>
          {"galatHeader" in hasil ? (
            <p role="alert" className={kelasPesan.galat}>
              {hasil.galatHeader}
            </p>
          ) : (
            <>
              <p>
                <b>{baris.length}</b> pengeluaran, total{" "}
                <b>{formatRupiah(baris.reduce((j, b) => j + b.jumlah, 0))}</b>.{" "}
                {langsung} langsung ke kantong, {baris.length - langsung} ke kotak
                masuk.
              </p>
              <ul className="space-y-1">
                {baris.slice(-5).map((b) => (
                  <li key={b.kunci} className="flex justify-between gap-3">
                    <span className="min-w-0 break-words">
                      {formatTanggal(b.tanggal)} · {b.catatan ?? "Tanpa catatan"}
                    </span>
                    <span className="shrink-0">{formatRupiah(b.jumlah)}</span>
                  </li>
                ))}
              </ul>
              <p className="text-teks-sekunder">
                Dilewati:{" "}
                {Object.entries(hasil.dilewati)
                  .filter(([, n]) => n > 0)
                  .map(([alasan, n]) => `${n} ${TEKS_DILEWATI[alasan as AlasanDilewati]}`)
                  .join(", ") || "tidak ada"}
              </p>
            </>
          )}
          {baris.length > 0 && (
            <button type="button" onClick={impor} disabled={sibuk} className={kelasTombol.utama}>
              {sibuk ? "Memproses..." : `Impor ${baris.length} transaksi`}
            </button>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={pilih}
        disabled={!siap || sibuk}
        className={kelasTombol.sekunder}
      >
        {sibuk ? "Memproses..." : berkas ? "Pilih file lain" : "Pilih Sheet dari Google"}
      </button>
    </div>
  );
}
