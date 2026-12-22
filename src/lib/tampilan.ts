// Fungsi bantu MURNI untuk tampilan (tidak membaca database, tidak mengubah
// aturan limit). Aturan angka tetap di src/lib/anggaran.ts; file ini hanya
// memilih, mengurutkan, dan menamai data yang sudah ada agar enak ditampilkan.

import {
  persenTerpakai,
  ringkasPeringatan,
  susunPeriode,
  type BarisPeriode,
  type Periode,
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

// Bahan tampilan satu kartu/cincin kantong.
//   - persen dan statusBulan: SELALU terhadap jatah BULANAN (itu yang dipakai
//     cincin, angka persen, dan warna kartu).
//   - statusPeringatan dan teksPeringatan: status terburuk di antara harian,
//     mingguan, dan bulanan, ditulis dengan nama periodenya ("Melebihi limit
//     harian"). Peringatan harian/mingguan cukup tampil sebagai tulisan; ia
//     tidak mengubah persen maupun warna cincin.
//   - periode: periode yang angkanya ditampilkan ("Sisa Rp..." / "Lewat
//     Rp..."): yang memicu peringatan, atau bulanan bila semuanya aman.
export type RingkasanKartu = {
  persen: number;
  statusBulan: Status;
  statusPeringatan: Status;
  teksPeringatan: string;
  periode: BarisPeriode;
};

// Terpakai tepat sama dengan limit (jatah habis, belum melebihi).
function adalahTepatLimit(p: BarisPeriode): boolean {
  return p.limit > 0 && p.terpakai === p.limit;
}

export function ringkasKartu(periode: BarisPeriode[]): RingkasanKartu {
  const bulanan =
    periode.find((p) => p.periode === "bulanan") ?? periode[periode.length - 1];
  const { status, pemicu } = ringkasPeringatan(periode);
  // Seri status: yang tepat mencapai limit didahulukan, lalu periode yang
  // lebih panjang (urutan terakhir).
  const calon = periode.filter((p) => pemicu.includes(p.periode));
  const dipilih =
    calon.find((p) => adalahTepatLimit(p)) ??
    calon[calon.length - 1] ??
    bulanan;
  return {
    persen: persenTerpakai(bulanan.terpakai, bulanan.limit),
    statusBulan: bulanan.status,
    statusPeringatan: status,
    teksPeringatan: teksStatusPeriode(status, dipilih.periode, adalahTepatLimit(dipilih)),
    periode: dipilih,
  };
}

// Urut dari persen BULANAN tertinggi ke terendah (sama dengan angka di
// cincin). Yang sama besar tetap dalam urutan semula.
export function urutPersenTertinggi(daftar: DataKantong[]): DataKantong[] {
  return daftar
    .map((k, indeks) => ({ k, indeks, persen: ringkasKartu(k.periode).persen }))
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

// Tulisan status dengan nama periode untuk harian dan mingguan: "Melebihi
// limit harian". Bulanan dan "Aman" tetap polos ("Melebihi limit"), karena
// bulanan adalah ukuran bawaan cincin.
// Tepat di limit (tepatLimit) ditulis "Mencapai limit".
export function teksStatusPeriode(
  status: Status,
  periode: Periode,
  tepatLimit = false,
): string {
  const dasar = status === "dekat" && tepatLimit ? "Mencapai limit" : TEKS_STATUS[status];
  if (status === "aman" || periode === "bulanan") return dasar;
  return `${dasar} ${periode}`;
}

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
