// Fungsi MURNI untuk halaman Laporan: menghitung angka dan tanggal dari data
// yang sudah dimuat. Tidak membaca database dan tidak mengubah aturan limit
// (aturan itu tetap di src/lib/anggaran.ts). Sengaja dipisah dari tampilan
// agar bisa diuji (src/lib/laporan.test.ts).
//
// Semua tanggal berbentuk teks "2026-12-19" (tahun-bulan-tanggal), tanggal
// kalender biasa tanpa jam. Dihitung dengan UTC supaya tidak pernah bergeser
// sehari karena zona waktu. "Hari ini" (menurut WIB) dikirim dari luar
// (hariIniWib di src/lib/waktu.ts); fungsi di sini tidak membaca jam sendiri.
// Minggu dimulai hari SENIN, sama dengan database (migrasi 8).

// ---------------------------------------------------------------------
// Tanggal
// ---------------------------------------------------------------------

const MS_HARI = 86_400_000;

function keMs(t: string): number {
  const [th, bl, tg] = t.split("-").map(Number);
  return Date.UTC(th, bl - 1, tg);
}

function dariMs(ms: number): string {
  const d = new Date(ms);
  const bl = String(d.getUTCMonth() + 1).padStart(2, "0");
  const tg = String(d.getUTCDate()).padStart(2, "0");
  return `${d.getUTCFullYear()}-${bl}-${tg}`;
}

export function tambahHari(t: string, n: number): string {
  return dariMs(keMs(t) + n * MS_HARI);
}

// Selisih hari (b - a).
export function selisihHari(a: string, b: string): number {
  return Math.round((keMs(b) - keMs(a)) / MS_HARI);
}

// 1 = Senin ... 7 = Minggu (seperti isodow di database).
export function hariKeMinggu(t: string): number {
  const h = new Date(keMs(t)).getUTCDay(); // 0 = Minggu
  return h === 0 ? 7 : h;
}

// Senin pada minggu yang memuat tanggal ini.
export function awalMinggu(t: string): string {
  return tambahHari(t, -(hariKeMinggu(t) - 1));
}

// Tujuh tanggal Senin..Minggu mulai dari `awal` (harus hari Senin).
export function hariMinggu(awal: string): string[] {
  return Array.from({ length: 7 }, (_, i) => tambahHari(awal, i));
}

export function awalBulan(t: string): string {
  return `${t.slice(0, 7)}-01`;
}

export function hariDalamBulan(t: string): number {
  const [th, bl] = t.split("-").map(Number);
  return new Date(Date.UTC(th, bl, 0)).getUTCDate();
}

export function akhirBulan(t: string): string {
  return `${t.slice(0, 7)}-${String(hariDalamBulan(t)).padStart(2, "0")}`;
}

// Tanggal ke-`hari` pada bulan (tahun, bulan 1..12); kalau bulan itu tidak
// punya tanggal tersebut (mis. 31 di bulan April), jatuh ke akhir bulan.
function tanggalDalamBulan(tahun: number, bulan: number, hari: number): string {
  const awal = `${tahun}-${String(bulan).padStart(2, "0")}-01`;
  const tg = Math.min(hari, hariDalamBulan(awal));
  return `${tahun}-${String(bulan).padStart(2, "0")}-${String(tg).padStart(2, "0")}`;
}

// Pindah ke bulan lain (tahun, bulan 1..12) dengan MEMPERTAHANKAN tanggal
// yang sama; bila bulan itu lebih pendek, dipakai akhir bulan. Hasilnya tidak
// pernah melewati hari ini.
export function pindahBulan(
  t: string,
  tahun: number,
  bulan: number,
  hariIni: string,
): string {
  const hasil = tanggalDalamBulan(tahun, bulan, Number(t.slice(8, 10)));
  return hasil > hariIni ? hariIni : hasil;
}

// Bergeser `selisih` bulan dari tanggal ini (aturan pertahankan-tanggal sama).
export function geserBulan(t: string, selisih: number, hariIni: string): string {
  const indeks = Number(t.slice(0, 4)) * 12 + (Number(t.slice(5, 7)) - 1) + selisih;
  return pindahBulan(t, Math.floor(indeks / 12), (indeks % 12) + 1, hariIni);
}

// Bergeser `selisih` minggu dengan mempertahankan hari dalam minggu
// (Sabtu tetap Sabtu); tidak pernah melewati hari ini.
export function geserMinggu(t: string, selisih: number, hariIni: string): string {
  const hasil = tambahHari(t, selisih * 7);
  return hasil > hariIni ? hariIni : hasil;
}

// Jendela data yang dimuat halaman Laporan: dari 14 hari sebelum 1 Januari
// tahun ini (agar "minggu lalu" untuk minggu pertama tahun ada) sampai hari ini.
export function rentangMuat(hariIni: string): { dari: string; sampai: string } {
  const januari = `${hariIni.slice(0, 4)}-01-01`;
  return { dari: tambahHari(awalMinggu(januari), -7), sampai: hariIni };
}

// Kalender satu bulan, minggu dimulai Senin. Sel di luar bulan = null.
export function susunKalender(t: string): (string | null)[][] {
  const awal = awalBulan(t);
  const jumlah = hariDalamBulan(t);
  const kosongDepan = hariKeMinggu(awal) - 1;
  const sel: (string | null)[] = [
    ...Array<null>(kosongDepan).fill(null),
    ...Array.from({ length: jumlah }, (_, i) => tambahHari(awal, i)),
  ];
  while (sel.length % 7 !== 0) sel.push(null);
  const baris: (string | null)[][] = [];
  for (let i = 0; i < sel.length; i += 7) baris.push(sel.slice(i, i + 7));
  return baris;
}

// ---------------------------------------------------------------------
// Teks tanggal (bahasa Indonesia, tetap sama di server dan di browser)
// ---------------------------------------------------------------------

const HARI_PENDEK = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
const HARI_PANJANG = [
  "Minggu",
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
];
const BULAN_PENDEK = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];
const BULAN_PANJANG = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

const idx = (t: string) => new Date(keMs(t)).getUTCDay();
const tg = (t: string) => Number(t.slice(8, 10));
const bl = (t: string) => Number(t.slice(5, 7)) - 1;

export const namaHariPendek = (t: string) => HARI_PENDEK[idx(t)];
// "14 Des"
export const tanggalPendek = (t: string) => `${tg(t)} ${BULAN_PENDEK[bl(t)]}`;
// "Sabtu, 19 Des"
export const hariTanggal = (t: string) =>
  `${HARI_PANJANG[idx(t)]}, ${tg(t)} ${BULAN_PENDEK[bl(t)]}`;
// "Sabtu, 19 Desember 2026" (untuk label pembaca layar)
export const hariTanggalLengkap = (t: string) =>
  `${HARI_PANJANG[idx(t)]}, ${tg(t)} ${BULAN_PANJANG[bl(t)]} ${t.slice(0, 4)}`;
// "Desember 2026"
export const namaBulanTahun = (t: string) =>
  `${BULAN_PANJANG[bl(t)]} ${t.slice(0, 4)}`;
export const namaBulanPendek = (n: number) => BULAN_PENDEK[n - 1];
// "Sen 14" (label batang)
export const labelBatang = (t: string) => `${HARI_PENDEK[idx(t)]} ${tg(t)}`;
// Judul kolom kalender Senin..Minggu.
export const JUDUL_KALENDER = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

// ---------------------------------------------------------------------
// Data harian
// ---------------------------------------------------------------------

// Satu baris hasil fungsi database laporan_harian (migrasi 9).
export type BarisHarian = {
  tanggal: string;
  kantong_id: string;
  jumlah: number;
  banyak_transaksi: number;
};

// Satu baris hasil fungsi database laporan_pribadi_lain (migrasi 11): jumlah
// transaksi PRIBADI anggota lain pada satu tanggal. Sengaja tanpa kantong,
// catatan, dan pencatat: angka ini hanya ikut ke TOTAL, tidak ke kantong.
export type BarisPribadiLain = {
  tanggal: string;
  jumlah: number;
};

// tanggal -> jumlah pribadi anggota lain.
export function petaPribadiLain(baris: BarisPribadiLain[]): Map<string, number> {
  const hasil = new Map<string, number>();
  for (const b of baris) {
    hasil.set(b.tanggal, (hasil.get(b.tanggal) ?? 0) + b.jumlah);
  }
  return hasil;
}

// Total per tanggal DITAMBAH pribadi anggota lain (peta baru; yang asli tidak
// diubah). Dipakai untuk total harian, batang, dan total bulan.
export function tambahPribadiLain(
  perHari: Map<string, number>,
  lain: ReadonlyMap<string, number>,
): Map<string, number> {
  const hasil = new Map(perHari);
  for (const [t, jumlah] of lain) {
    hasil.set(t, (hasil.get(t) ?? 0) + jumlah);
  }
  return hasil;
}

export type KantongLaporan = {
  id: string;
  nama: string;
  limit_bulanan: number;
  limit_harian: number | null;
  variabel: boolean;
};

// Total per tanggal. `hanya` membatasi ke kantong tertentu (null = semua).
export function totalPerHari(
  baris: BarisHarian[],
  hanya: ReadonlySet<string> | null = null,
): Map<string, number> {
  const hasil = new Map<string, number>();
  for (const b of baris) {
    if (hanya && !hanya.has(b.kantong_id)) continue;
    hasil.set(b.tanggal, (hasil.get(b.tanggal) ?? 0) + b.jumlah);
  }
  return hasil;
}

// Tanggal yang punya transaksi apa pun (untuk "tidak ada data" di kalender).
export function tanggalAdaData(
  baris: BarisHarian[],
  lain: ReadonlyMap<string, number> | null = null,
): Set<string> {
  const hasil = new Set(baris.map((b) => b.tanggal));
  if (lain) for (const [t, jumlah] of lain) if (jumlah > 0) hasil.add(t);
  return hasil;
}

// Jatah harian = jumlah limit_harian semua kantong yang punya limit harian.
// Tidak ada satu pun -> null (garis jatah dan status disembunyikan).
export function jatahHarian(kantong: KantongLaporan[]): number | null {
  const punya = kantong.filter((k) => k.limit_harian !== null);
  if (punya.length === 0) return null;
  return punya.reduce((jumlah, k) => jumlah + (k.limit_harian ?? 0), 0);
}

// Kantong yang dibandingkan dengan jatah harian (yang punya limit harian).
// Tidak ada jatah -> null, artinya batang memakai semua kantong.
export function kantongPembanding(
  kantong: KantongLaporan[],
): ReadonlySet<string> | null {
  const id = kantong.filter((k) => k.limit_harian !== null).map((k) => k.id);
  return id.length === 0 ? null : new Set(id);
}

export type StatusHari = "kosong" | "aman" | "lewat" | "netral";

// "kosong" = tidak ada transaksi hari itu; "netral" = ada data tetapi tidak
// ada jatah untuk dibandingkan; "aman" = belanja <= jatah; "lewat" = lebih.
export function statusHari(
  adaData: boolean,
  belanja: number,
  jatah: number | null,
): StatusHari {
  if (!adaData) return "kosong";
  if (jatah === null) return "netral";
  return belanja <= jatah ? "aman" : "lewat";
}

// Persen belanja terhadap jatah, dibulatkan ke bawah (seperti persenTerpakai).
export function persenJatah(belanja: number, jatah: number): number {
  if (jatah <= 0) return belanja > 0 ? 100 : 0;
  return Math.floor((belanja * 100) / jatah);
}

// ---------------------------------------------------------------------
// Minggu
// ---------------------------------------------------------------------

export function totalRentang(
  perHari: Map<string, number>,
  dari: string,
  sampai: string,
): number {
  let jumlah = 0;
  for (let t = dari; t <= sampai; t = tambahHari(t, 1)) {
    jumlah += perHari.get(t) ?? 0;
  }
  return jumlah;
}

export type Perbandingan = { arah: "naik" | "turun"; persen: number };

// "N% vs minggu lalu". Hanya ada bila KEDUA minggu sudah selesai (Minggu
// terakhirnya <= hari ini) dan minggu lalu ada di data yang dimuat
// (mulai >= dataMulai), serta minggu lalu punya belanja (kalau 0, persen
// tidak bermakna). Sama persis (0%) -> null.
export function bandingkanMinggu(
  perHari: Map<string, number>,
  awalMingguIni: string,
  hariIni: string,
  dataMulai: string,
): Perbandingan | null {
  const akhirIni = tambahHari(awalMingguIni, 6);
  const awalLalu = tambahHari(awalMingguIni, -7);
  if (akhirIni > hariIni || awalLalu < dataMulai) return null;
  const ini = totalRentang(perHari, awalMingguIni, akhirIni);
  const lalu = totalRentang(perHari, awalLalu, tambahHari(awalLalu, 6));
  if (lalu <= 0) return null;
  const persen = Math.round((Math.abs(ini - lalu) * 100) / lalu);
  if (persen === 0) return null;
  return { arah: ini > lalu ? "naik" : "turun", persen };
}

// Skala tinggi batang: nilai terbesar di grafik, atau jatah x 1,3 bila lebih
// besar (supaya garis jatah selalu terlihat dengan ruang di atasnya).
export function skalaBatang(jatah: number | null, nilai: number[]): number {
  const tertinggi = Math.max(0, ...nilai);
  const acuan = jatah === null ? 0 : jatah * 1.3;
  return Math.max(acuan, tertinggi, 1);
}

// Tinggi batang dalam piksel (0 untuk nilai 0). Batang yang sangat pendek
// tetap setinggi 4px supaya terlihat.
export function tinggiBatang(nilai: number, skala: number, maks = 150): number {
  if (nilai <= 0) return 0;
  return Math.max(4, Math.round((nilai / skala) * maks));
}

// ---------------------------------------------------------------------
// Bulan
// ---------------------------------------------------------------------

export function totalPerKantong(
  baris: BarisHarian[],
  dari: string,
  sampai: string,
): Map<string, number> {
  const hasil = new Map<string, number>();
  for (const b of baris) {
    if (b.tanggal < dari || b.tanggal > sampai) continue;
    hasil.set(b.kantong_id, (hasil.get(b.kantong_id) ?? 0) + b.jumlah);
  }
  return hasil;
}

export type BilahLaporan = {
  // Lebar isi bilah, 0..100 (skala 130% dari limit).
  lebar: number;
  // Posisi garis penanda "100% limit" pada bilah itu (sekitar 76,9).
  penanda: number;
  lewat: boolean;
};

const SKALA_BILAH = 1.3;

// Bilah dengan skala 130%: penuh (100% lebar) berarti 130% dari limit, dan
// ada garis tipis di titik 100% limit.
export function bilahLaporan(terpakai: number, limit: number): BilahLaporan {
  const penanda = 100 / SKALA_BILAH;
  if (limit <= 0) {
    return { lebar: terpakai > 0 ? 100 : 0, penanda, lewat: terpakai > 0 };
  }
  const lebar = Math.min(100, Math.max(0, (terpakai / (limit * SKALA_BILAH)) * 100));
  return { lebar, penanda, lewat: terpakai > limit };
}

// Apakah seluruh bulan dari tanggal ini ada di jendela data yang dimuat?
// (Bulan pertama jendela bisa terpotong.)
export function bulanLengkap(dataMulai: string, t: string): boolean {
  return awalBulan(t) >= dataMulai;
}

export type StatusBulan = "berjalan" | "selesai";

export function statusBulan(t: string, hariIni: string): StatusBulan {
  return t.slice(0, 7) === hariIni.slice(0, 7) ? "berjalan" : "selesai";
}
