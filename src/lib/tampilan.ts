// Fungsi bantu MURNI untuk tampilan (tidak membaca database, tidak mengubah
// aturan limit). Aturan angka tetap di src/lib/anggaran.ts; file ini hanya
// memilih, mengurutkan, dan menamai data yang sudah ada agar enak ditampilkan.

import {
  persenTerpakai,
  ringkasPeringatan,
  susunPeriode,
  type BarisPeriode,
  type Status,
} from "@/lib/anggaran";

// ---------------------------------------------------------------------
// Data kantong siap tampil
// ---------------------------------------------------------------------

export type DataKantong = {
  id: string;
  nama: string;
  // Pilihan ikon pengguna; null = otomatis dari nama (lihat pilihIkon).
  ikon: string | null;
  variabel: boolean;
  // Hasil susunPeriode(): 3 baris untuk kantong variabel, 1 baris (bulanan)
  // untuk yang lain.
  periode: BarisPeriode[];
};

type BarisKantong = {
  id: string;
  nama: string;
  ikon: string | null;
  limit_bulanan: number;
  limit_harian: number | null;
  limit_mingguan: number | null;
  variabel: boolean;
};

type BarisRingkasan = {
  kantong_id: string;
  terpakai_harian: number;
  terpakai_mingguan: number;
  terpakai_bulanan: number;
};

// Menggabungkan daftar kantong dengan hasil ringkasan_kantong (dari database)
// menjadi DataKantong. Kantong tanpa baris ringkasan dianggap terpakai 0.
export function susunDataKantong(
  kantong: BarisKantong[],
  ringkasan: BarisRingkasan[],
): DataKantong[] {
  const perKantong = new Map(ringkasan.map((r) => [r.kantong_id, r]));
  return kantong.map((k) => {
    const r = perKantong.get(k.id);
    return {
      id: k.id,
      nama: k.nama,
      ikon: k.ikon,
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
}

export type PeriodeTerparah = BarisPeriode & { persen: number };

// Periode dengan persen pemakaian tertinggi di antara harian/mingguan/bulanan
// yang ada untuk satu kantong. Kalau sama besar, yang lebih pendek (urutan
// pertama) dipilih.
export function periodeTerparah(periode: BarisPeriode[]): PeriodeTerparah {
  let terbaik = periode[0];
  let persenTerbaik = persenTerpakai(terbaik.terpakai, terbaik.limit);
  for (const p of periode.slice(1)) {
    const persen = persenTerpakai(p.terpakai, p.limit);
    if (persen > persenTerbaik) {
      terbaik = p;
      persenTerbaik = persen;
    }
  }
  return { ...terbaik, persen: persenTerbaik };
}

// Urut dari persen periode-terparah tertinggi ke terendah. Yang sama besar
// tetap dalam urutan semula.
export function urutPersenTertinggi(daftar: DataKantong[]): DataKantong[] {
  return daftar
    .map((k, indeks) => ({ k, indeks, persen: periodeTerparah(k.periode).persen }))
    .sort((a, b) => b.persen - a.persen || a.indeks - b.indeks)
    .map((x) => x.k);
}

// Status terburuk di antara semua kantong ("aman" kalau daftarnya kosong).
export function statusKeseluruhan(daftar: DataKantong[]): Status {
  const urutan: Record<Status, number> = { aman: 0, dekat: 1, lewat: 2 };
  let terburuk: Status = "aman";
  for (const k of daftar) {
    const s = ringkasPeringatan(k.periode).status;
    if (urutan[s] > urutan[terburuk]) terburuk = s;
  }
  return terburuk;
}

// Tulisan status yang dipakai di kartu. "Mendekati limit" dan "Melebihi
// limit" sama persis dengan yang sudah ada sejak Tahap 3.
export const TEKS_STATUS: Record<Status, string> = {
  aman: "Aman",
  dekat: "Mendekati limit",
  lewat: "Melebihi limit",
};

// ---------------------------------------------------------------------
// Tanggal
// ---------------------------------------------------------------------

// Sisa hari di bulan ini, HARI INI IKUT DIHITUNG: "2026-12-19" -> 13
// (19 sampai 31 Desember). Pada hari terakhir bulan hasilnya 1.
export function sisaHariBulan(tanggal: string): number {
  const [tahun, bulan, hari] = tanggal.split("-").map(Number);
  const hariTerakhir = new Date(Date.UTC(tahun, bulan, 0)).getUTCDate();
  return hariTerakhir - hari + 1;
}

// ---------------------------------------------------------------------
// Ikon dan inisial
// ---------------------------------------------------------------------

export type KunciIkon =
  | "dapur"
  | "listrik"
  | "mobil"
  | "tameng"
  | "hati"
  | "sehat"
  | "rumah"
  | "payung"
  | "dompet"
  | "makan";

// Urutan penting: aturan paling atas yang cocok yang menang.
const ATURAN_IKON: [KunciIkon, string[]][] = [
  ["dapur", ["makan", "dapur", "belanja"]],
  ["mobil", ["transport", "kendaraan"]],
  ["tameng", ["tabungan", "darurat"]],
  ["listrik", ["listrik", "air", "pulsa", "internet"]],
  ["makan", ["hiburan", "jajan"]],
  ["hati", ["sosial", "zakat"]],
  ["sehat", ["kesehatan"]],
  ["rumah", ["sewa", "kontrakan", "rumah"]],
  ["payung", ["lain", "terduga"]],
];

// Memilih ikon dari kata kunci pada nama kantong (huruf besar-kecil
// diabaikan, kata kunci boleh bagian dari kata: "transportasi" cocok dengan
// "transport"). Tidak ada yang cocok -> "dompet".
export function kunciIkon(nama: string): KunciIkon {
  const kecil = nama.toLowerCase();
  for (const [kunci, kataKunci] of ATURAN_IKON) {
    if (kataKunci.some((kata) => kecil.includes(kata))) return kunci;
  }
  return "dompet";
}

// Daftar ikon yang bisa dipilih pengguna, dengan label untuk layar. Urutan =
// urutan tampil di pemilih. Kuncinya HARUS sama dengan constraint
// kantong_ikon_valid di migrasi 13.
export const DAFTAR_IKON: { kunci: KunciIkon; label: string }[] = [
  { kunci: "rumah", label: "Rumah" },
  { kunci: "dapur", label: "Dapur" },
  { kunci: "makan", label: "Makan" },
  { kunci: "mobil", label: "Kendaraan" },
  { kunci: "listrik", label: "Listrik" },
  { kunci: "sehat", label: "Kesehatan" },
  { kunci: "hati", label: "Sosial" },
  { kunci: "tameng", label: "Tabungan" },
  { kunci: "payung", label: "Cadangan" },
  { kunci: "dompet", label: "Dompet" },
];

export function adalahKunciIkon(nilai: unknown): nilai is KunciIkon {
  return DAFTAR_IKON.some((i) => i.kunci === nilai);
}

// Ikon yang dipakai untuk sebuah kantong: pilihan pengguna bila sah, kalau
// tidak (kosong atau nilai tak dikenal) otomatis dari nama.
export function pilihIkon(nama: string, ikon?: string | null): KunciIkon {
  return adalahKunciIkon(ikon) ? ikon : kunciIkon(nama);
}

// Satu huruf awal (huruf besar) untuk lingkaran anggota. "?" bila kosong.
export function inisial(nama: string): string {
  return Array.from(nama.trim())[0]?.toUpperCase() ?? "?";
}
