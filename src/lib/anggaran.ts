// Logika limit dan peringatan untuk Beranda. Fungsi-fungsi di sini murni
// (hanya menghitung angka), jadi gampang diperiksa.
//
// Aturan peringatan (sesuai permintaan produk):
//   terpakai >= 90% limit  -> "mendekati limit" (kuning; termasuk tepat 100%)
//   terpakai >  limit      -> "melebihi limit"  (merah; harus LEBIH dari limit)
// Terpakai tepat 100% berarti jatah habis, belum melebihi. Perbandingan
// memakai bilangan bulat (bukan pecahan) agar tidak ada galat pembulatan di
// batas persis 90% dan 100%.

export type Periode = "harian" | "mingguan" | "bulanan";
export type Status = "aman" | "dekat" | "lewat";

export const NAMA_PERIODE: Record<Periode, string> = {
  harian: "Harian",
  mingguan: "Mingguan",
  bulanan: "Bulanan",
};

export function hitungStatus(terpakai: number, limit: number): Status {
  // Limit 0: berapa pun pemakaian di atas 0 langsung melebihi.
  if (limit <= 0) return terpakai > 0 ? "lewat" : "aman";
  if (terpakai > limit) return "lewat";
  if (terpakai * 100 >= limit * 90) return "dekat";
  return "aman";
}

// Persen terpakai, dibulatkan KE BAWAH agar 89,9% tidak tampil "90%" padahal
// belum kuning. Tidak dipotong di 100 (boleh "135%"); untuk lebar bilah
// pakai lebarBilah().
export function persenTerpakai(terpakai: number, limit: number): number {
  if (limit <= 0) return terpakai > 0 ? 100 : 0;
  return Math.floor((terpakai * 100) / limit);
}

// Lebar bilah kemajuan, 0..100.
export function lebarBilah(terpakai: number, limit: number): number {
  return Math.min(100, Math.max(0, persenTerpakai(terpakai, limit)));
}

export type BarisPeriode = {
  periode: Periode;
  terpakai: number;
  limit: number;
  status: Status;
};

export type RingkasanPeringatan = {
  // Status terburuk di antara semua periode yang ditampilkan.
  status: Status;
  // Periode-periode yang memicu status terburuk itu (kosong bila "aman").
  pemicu: Periode[];
};

const URUTAN_BURUK: Record<Status, number> = { aman: 0, dekat: 1, lewat: 2 };

export function ringkasPeringatan(baris: BarisPeriode[]): RingkasanPeringatan {
  let terburuk: Status = "aman";
  for (const b of baris) {
    if (URUTAN_BURUK[b.status] > URUTAN_BURUK[terburuk]) terburuk = b.status;
  }
  if (terburuk === "aman") return { status: "aman", pemicu: [] };
  return {
    status: terburuk,
    pemicu: baris.filter((b) => b.status === terburuk).map((b) => b.periode),
  };
}

// Kantong variabel menampilkan harian + mingguan + bulanan; kantong biasa
// hanya bulanan.
export function susunPeriode(k: {
  variabel: boolean;
  limit_bulanan: number;
  limit_harian: number | null;
  limit_mingguan: number | null;
  terpakai_harian: number;
  terpakai_mingguan: number;
  terpakai_bulanan: number;
}): BarisPeriode[] {
  const baris: BarisPeriode[] = [];
  const tambah = (periode: Periode, terpakai: number, limit: number) =>
    baris.push({ periode, terpakai, limit, status: hitungStatus(terpakai, limit) });

  if (k.variabel && k.limit_harian !== null && k.limit_mingguan !== null) {
    tambah("harian", k.terpakai_harian, k.limit_harian);
    tambah("mingguan", k.terpakai_mingguan, k.limit_mingguan);
  }
  tambah("bulanan", k.terpakai_bulanan, k.limit_bulanan);
  return baris;
}
