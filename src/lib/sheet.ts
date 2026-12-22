// Pembaca Google Sheet "Transaksi" milik pengguna (hasil asisten Gmail di
// Apps Script) menjadi baris impor untuk impor_transaksi(). FUNGSI MURNI:
// tidak memanggil Google dan tidak menyentuh database, jadi bisa diuji
// dengan data karangan. Pemanggilan Google (Picker, Sheets API) ada di 4b-2.
//
// Bentuk Sheet (14 kolom, dicocokkan lewat NAMA header, bukan urutan):
//   Tanggal | Waktu | Periode | Sumber | Jenis | Kategori | Rincian |
//   Merchant / Tujuan | Nominal | Metode | Status | Subjek Email |
//   Catatan | ID Pesan
// Nilai dibaca dengan valueRenderOption=UNFORMATTED_VALUE dan
// dateTimeRenderOption=SERIAL_NUMBER: tanggal berupa nomor seri, nominal
// berupa angka murni. Teks tanggal ("22 Des 2026") tetap dikenali sebagai
// cadangan.
//
// Aturan:
//  - Hanya Jenis = "Pengeluaran" yang diimpor. Pemasukan, Transfer Internal,
//    dan Diabaikan dilewati. Status "Duplikat" dilewati.
//  - Sidik jari = "gs-" + ID Pesan (ID Pesan wajib ada dan hanya huruf,
//    angka, : _ . -). Awalan membedakannya dari baris contoh.
//  - Catatan = Merchant / Tujuan, kalau kosong Rincian; dirapikan agar
//    lolos aturan database (maks 100 karakter, tanpa karakter tak terlihat).
//  - Kategori yang SAMA PERSIS (huruf besar/kecil diabaikan) dengan nama
//    sebuah kantong langsung diarahkan ke kantong itu; selain itu masuk
//    kotak masuk untuk dikategorikan.

import type { BarisImpor } from "@/lib/impor";
import { MAKS_BARIS_IMPOR, normalisasiTeks } from "@/lib/impor";
import { periksaRupiah } from "@/lib/format";
import {
  MAKS_CATATAN,
  MAKS_JUMLAH_TRANSAKSI,
  TANGGAL_PALING_AWAL,
  catatanValid,
} from "@/lib/konstanta";

export type NilaiSel = string | number | boolean | null | undefined;

export type AlasanDilewati =
  | "bukan_pengeluaran"
  | "duplikat"
  | "id_tidak_valid"
  | "tanggal_tidak_valid"
  | "sebelum_tanggal_mulai"
  | "nominal_tidak_valid";

export type HasilBacaSheet =
  | { galatHeader: string }
  | {
      baris: BarisImpor[];
      dilewati: Record<AlasanDilewati, number>;
    };

const WAJIB = ["tanggal", "jenis", "nominal", "id pesan"] as const;

const BULAN: Record<string, number> = {
  jan: 1, januari: 1, january: 1,
  feb: 2, februari: 2, february: 2,
  mar: 3, maret: 3, march: 3,
  apr: 4, april: 4,
  mei: 5, may: 5,
  jun: 6, juni: 6, june: 6,
  jul: 7, juli: 7, july: 7,
  agu: 8, agt: 8, agustus: 8, aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  okt: 10, oktober: 10, oct: 10, october: 10,
  nov: 11, november: 11,
  des: 12, desember: 12, dec: 12, december: 12,
};

const dua = (n: number) => String(n).padStart(2, "0");

function susunTanggal(t: number, b: number, h: number): string | null {
  const d = new Date(Date.UTC(t, b - 1, h));
  if (d.getUTCFullYear() !== t || d.getUTCMonth() !== b - 1 || d.getUTCDate() !== h) {
    return null; // 31 Feb dan sejenisnya
  }
  return `${t}-${dua(b)}-${dua(h)}`;
}

// Nomor seri Sheets (hari sejak 30 Des 1899) atau teks -> "2026-12-22".
export function bacaTanggalSel(nilai: NilaiSel): string | null {
  if (typeof nilai === "number") {
    if (!Number.isFinite(nilai) || nilai < 1 || nilai > 100000) return null;
    const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(nilai) * 86400000);
    return `${d.getUTCFullYear()}-${dua(d.getUTCMonth() + 1)}-${dua(d.getUTCDate())}`;
  }
  if (typeof nilai !== "string") return null;
  const teks = nilai.trim().toLowerCase();
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(teks);
  if (m) return susunTanggal(+m[1], +m[2], +m[3]);
  m = /^(\d{1,2})[ -/]([a-z]+)\.?[ -/](\d{4})$/.exec(teks);
  if (m && BULAN[m[2]]) return susunTanggal(+m[3], BULAN[m[2]], +m[1]);
  return null;
}

export function bacaNominalSel(nilai: NilaiSel): number | null {
  let angka: number;
  if (typeof nilai === "number") {
    if (!Number.isFinite(nilai)) return null;
    angka = Math.round(nilai);
  } else if (typeof nilai === "string") {
    // Bentuk teks "Rp1.500.000": pakai pembaca Rupiah yang ketat.
    const hasil = periksaRupiah(nilai);
    if (!("angka" in hasil)) return null;
    angka = hasil.angka;
  } else {
    return null;
  }
  return angka >= 1 && angka <= MAKS_JUMLAH_TRANSAKSI ? angka : null;
}

// Rapikan teks bebas jadi catatan yang lolos database, atau null bila kosong.
const POLA_BUANG =
  /[\u0001-\u001F\u007F-\u009F\u00AD\u061C\u200B-\u200F\u2028\u2029\u202A-\u202E\u2060-\u2064\u2066-\u2069\u3164\uFEFF]/g;

export function rapikanCatatan(nilai: NilaiSel): string | null {
  if (nilai === null || nilai === undefined) return null;
  const teks = String(nilai).replace(POLA_BUANG, " ").replace(/\s+/g, " ").trim();
  if (teks === "") return null;
  const potong = Array.from(teks).slice(0, MAKS_CATATAN).join("").trim();
  return potong !== "" && catatanValid(potong) ? potong : null;
}

const POLA_ID = /^[A-Za-z0-9:_.-]{5,117}$/; // + awalan "gs-" => 8..120

function teks(nilai: NilaiSel): string {
  return nilai === null || nilai === undefined ? "" : String(nilai).trim();
}

export function bacaSheetTransaksi(
  nilai: NilaiSel[][],
  opsi: {
    hariIni: string;
    // Hanya tanggal sejak ini yang diimpor (mis. tanggal impor terakhir).
    mulaiDari?: string;
    kantong: { id: string; nama: string }[];
  },
): HasilBacaSheet {
  if (nilai.length === 0) return { galatHeader: "Sheet kosong." };
  const kolom = new Map<string, number>();
  nilai[0].forEach((h, i) => {
    const nama = normalisasiTeks(teks(h));
    if (nama !== "" && !kolom.has(nama)) kolom.set(nama, i);
  });
  const hilang = WAJIB.filter((w) => !kolom.has(w));
  if (hilang.length > 0) {
    return {
      galatHeader: `Kolom wajib tidak ditemukan: ${hilang.join(", ")}. Pastikan baris pertama berisi nama kolom seperti di template.`,
    };
  }
  const ambil = (baris: NilaiSel[], nama: string): NilaiSel => {
    const i = kolom.get(nama);
    return i === undefined ? undefined : baris[i];
  };

  const petaKantong = new Map<string, string>();
  for (const k of opsi.kantong) {
    const n = normalisasiTeks(k.nama);
    if (!petaKantong.has(n)) petaKantong.set(n, k.id);
  }
  const batasBawah = opsi.mulaiDari && opsi.mulaiDari > TANGGAL_PALING_AWAL
    ? opsi.mulaiDari
    : TANGGAL_PALING_AWAL;

  const dilewati: Record<AlasanDilewati, number> = {
    bukan_pengeluaran: 0,
    duplikat: 0,
    id_tidak_valid: 0,
    tanggal_tidak_valid: 0,
    sebelum_tanggal_mulai: 0,
    nominal_tidak_valid: 0,
  };
  const baris: BarisImpor[] = [];
  const terlihat = new Set<string>();

  for (const b of nilai.slice(1)) {
    if (b.every((s) => teks(s) === "")) continue; // baris kosong bukan "dilewati"
    if (normalisasiTeks(teks(ambil(b, "jenis"))) !== "pengeluaran") {
      dilewati.bukan_pengeluaran++;
      continue;
    }
    if (normalisasiTeks(teks(ambil(b, "status"))) === "duplikat") {
      dilewati.duplikat++;
      continue;
    }
    const id = teks(ambil(b, "id pesan"));
    if (!POLA_ID.test(id)) {
      dilewati.id_tidak_valid++;
      continue;
    }
    const kunci = `gs-${id}`;
    if (terlihat.has(kunci)) {
      dilewati.duplikat++;
      continue;
    }
    const tanggal = bacaTanggalSel(ambil(b, "tanggal"));
    if (!tanggal || tanggal < TANGGAL_PALING_AWAL || tanggal > opsi.hariIni) {
      dilewati.tanggal_tidak_valid++;
      continue;
    }
    if (tanggal < batasBawah) {
      dilewati.sebelum_tanggal_mulai++;
      continue;
    }
    const jumlah = bacaNominalSel(ambil(b, "nominal"));
    if (jumlah === null) {
      dilewati.nominal_tidak_valid++;
      continue;
    }
    terlihat.add(kunci);
    const sumber = rapikanCatatan(ambil(b, "sumber"));
    baris.push({
      kunci,
      tanggal,
      jumlah,
      catatan:
        rapikanCatatan(ambil(b, "merchant / tujuan")) ??
        rapikanCatatan(ambil(b, "rincian")),
      sumber: sumber ? Array.from(sumber).slice(0, 40).join("") : null,
      kantong_id: petaKantong.get(normalisasiTeks(teks(ambil(b, "kategori")))) ?? null,
    });
  }
  return { baris, dilewati };
}

// Bagi baris menjadi kelompok <= 200 (batas satu panggilan impor_transaksi).
export function bagiKelompok<T>(baris: T[], ukuran = MAKS_BARIS_IMPOR): T[][] {
  const hasil: T[][] = [];
  for (let i = 0; i < baris.length; i += ukuran) hasil.push(baris.slice(i, i + ukuran));
  return hasil;
}
