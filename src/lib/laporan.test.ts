import { describe, expect, it } from "vitest";
import {
  awalMinggu,
  bandingkanMinggu,
  bilahLaporan,
  bulanLengkap,
  geserBulan,
  geserMinggu,
  hariMinggu,
  jatahHarian,
  kantongPembanding,
  labelBatang,
  pindahBulan,
  persenJatah,
  rentangMuat,
  petaPribadiLain,
  skalaBatang,
  statusBulan,
  statusHari,
  susunKalender,
  tambahHari,
  tambahPribadiLain,
  tanggalAdaData,
  tanggalPendek,
  tinggiBatang,
  totalPerHari,
  totalPerKantong,
  type BarisHarian,
  type KantongLaporan,
} from "@/lib/laporan";

const kantong = (
  id: string,
  limit_harian: number | null,
): KantongLaporan => ({
  id,
  nama: id,
  limit_bulanan: 1_000_000,
  limit_harian,
  variabel: limit_harian !== null,
});

const baris = (tanggal: string, kantong_id: string, jumlah: number): BarisHarian => ({
  tanggal,
  kantong_id,
  jumlah,
  banyak_transaksi: 1,
});

describe("tanggal dan minggu (mulai Senin)", () => {
  it("awalMinggu: Senin tetap Senin, Minggu mundur enam hari", () => {
    expect(awalMinggu("2026-12-14")).toBe("2026-12-14"); // Senin
    expect(awalMinggu("2026-12-20")).toBe("2026-12-14"); // Minggu
    expect(awalMinggu("2026-12-19")).toBe("2026-12-14"); // Sabtu
    expect(awalMinggu("2026-01-01")).toBe("2025-12-29"); // Kamis, lintas tahun
  });
  it("hariMinggu memberi tujuh hari berurutan", () => {
    expect(hariMinggu("2026-12-28")).toEqual([
      "2026-12-28",
      "2026-12-29",
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
      "2027-01-03",
    ]);
  });
  it("tambahHari lintas akhir bulan dan tahun kabisat", () => {
    expect(tambahHari("2028-02-28", 1)).toBe("2028-02-29");
    expect(tambahHari("2026-02-28", 1)).toBe("2026-03-01");
    expect(tambahHari("2026-01-01", -1)).toBe("2025-12-31");
  });
  it("label: 'Sen 14' dan '14 Des'", () => {
    expect(labelBatang("2026-12-14")).toBe("Sen 14");
    expect(labelBatang("2026-12-20")).toBe("Min 20");
    expect(tanggalPendek("2026-12-14")).toBe("14 Des");
  });
  it("geserMinggu mempertahankan hari dan tidak melewati hari ini", () => {
    expect(geserMinggu("2026-12-19", -1, "2026-12-19")).toBe("2026-12-12");
    expect(geserMinggu("2026-12-12", 1, "2026-12-17")).toBe("2026-12-17");
  });
});

describe("kalender dan pindah bulan", () => {
  it("susunKalender: Desember 2026 mulai Selasa, 31 hari, kelipatan 7", () => {
    const k = susunKalender("2026-12-19");
    expect(k.every((b) => b.length === 7)).toBe(true);
    expect(k[0]).toEqual([null, "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"]);
    expect(k.flat().filter(Boolean)).toHaveLength(31);
    expect(k.at(-1)?.at(-1)).toBeNull();
  });
  it("susunKalender: Februari 2027 (28 hari, mulai Senin) tepat empat minggu", () => {
    const k = susunKalender("2027-02-10");
    expect(k).toHaveLength(4);
    expect(k[0][0]).toBe("2027-02-01");
    expect(k[3][6]).toBe("2027-02-28");
  });
  it("pindah bulan mempertahankan tanggal yang sama", () => {
    expect(pindahBulan("2026-12-19", 2026, 10, "2026-12-19")).toBe("2026-10-19");
  });
  it("pindah ke bulan yang lebih pendek -> akhir bulan", () => {
    expect(pindahBulan("2026-03-31", 2026, 2, "2026-12-19")).toBe("2026-02-28");
    expect(pindahBulan("2026-10-31", 2026, 11, "2026-12-19")).toBe("2026-11-30");
    expect(pindahBulan("2028-03-30", 2028, 2, "2028-12-19")).toBe("2028-02-29");
  });
  it("tidak pernah melewati hari ini", () => {
    // Hari ini 12 Des; pindah dari 20 Nov ke Des -> 12 Des (bukan 20 Des).
    expect(pindahBulan("2026-11-20", 2026, 12, "2026-12-12")).toBe("2026-12-12");
  });
  it("geserBulan lintas tahun", () => {
    expect(geserBulan("2026-01-15", -1, "2026-12-19")).toBe("2025-12-15");
    expect(geserBulan("2025-12-31", 1, "2026-12-19")).toBe("2026-01-31");
    expect(geserBulan("2026-01-31", 1, "2026-12-19")).toBe("2026-02-28");
  });
  it("statusBulan: berjalan atau selesai", () => {
    expect(statusBulan("2026-12-01", "2026-12-19")).toBe("berjalan");
    expect(statusBulan("2026-11-30", "2026-12-19")).toBe("selesai");
  });
});

describe("jendela data", () => {
  it("rentangMuat mulai dari minggu sebelum minggu pertama tahun (maks 400 hari)", () => {
    const r = rentangMuat("2026-12-19");
    expect(r.dari).toBe("2025-12-22"); // 1 Jan 2026 Kamis -> Senin 29 Des -> 22 Des
    expect(r.sampai).toBe("2026-12-19");
    expect(
      (Date.parse(r.sampai) - Date.parse(r.dari)) / 86_400_000,
    ).toBeLessThanOrEqual(400);
  });
  it("bulanLengkap: bulan pertama jendela terpotong", () => {
    expect(bulanLengkap("2025-12-22", "2025-12-29")).toBe(false);
    expect(bulanLengkap("2025-12-22", "2026-01-05")).toBe(true);
  });
});

describe("jatah harian dan status hari", () => {
  const daftar = [kantong("makan", 45000), kantong("trans", 20000), kantong("sewa", null)];
  it("jatah = jumlah limit_harian kantong yang punya limit harian", () => {
    expect(jatahHarian(daftar)).toBe(65000);
  });
  it("tidak ada limit harian -> null", () => {
    expect(jatahHarian([kantong("sewa", null)])).toBeNull();
    expect(jatahHarian([])).toBeNull();
  });
  it("kantong pembanding hanya yang punya limit harian", () => {
    expect([...(kantongPembanding(daftar) ?? [])]).toEqual(["makan", "trans"]);
    expect(kantongPembanding([kantong("sewa", null)])).toBeNull();
  });
  it("status: tepat sama dengan jatah masih aman; lebih satu rupiah = lewat", () => {
    expect(statusHari(true, 65000, 65000)).toBe("aman");
    expect(statusHari(true, 65001, 65000)).toBe("lewat");
  });
  it("status: tanpa data = kosong; tanpa jatah = netral", () => {
    expect(statusHari(false, 0, 65000)).toBe("kosong");
    expect(statusHari(true, 10000, null)).toBe("netral");
  });
  it("ada transaksi tetapi hanya di kantong non-harian -> belanja harian 0 = aman", () => {
    const b = [baris("2026-12-19", "sewa", 1_500_000)];
    const harian = totalPerHari(b, kantongPembanding(daftar));
    expect(harian.get("2026-12-19") ?? 0).toBe(0);
    expect(statusHari(true, harian.get("2026-12-19") ?? 0, 65000)).toBe("aman");
    expect(totalPerHari(b).get("2026-12-19")).toBe(1_500_000);
  });
  it("persenJatah dibulatkan ke bawah", () => {
    expect(persenJatah(64999, 65000)).toBe(99);
    expect(persenJatah(97500, 65000)).toBe(150);
    expect(persenJatah(5, 0)).toBe(100);
    expect(persenJatah(0, 0)).toBe(0);
  });
});

describe("perbandingan dengan minggu lalu", () => {
  const hariIni = "2026-12-19"; // Sabtu
  const dataMulai = "2025-12-22";
  // Minggu 7-13 Des: 100.000; minggu 14-20 Des: 150.000 (belum selesai)
  const perHari = totalPerHari([
    baris("2026-12-08", "a", 100_000),
    baris("2026-12-15", "a", 150_000),
    baris("2026-11-30", "a", 200_000),
    baris("2026-12-02", "a", 100_000),
  ]);
  it("minggu berjalan (belum selesai) tidak punya perbandingan", () => {
    expect(bandingkanMinggu(perHari, "2026-12-14", hariIni, dataMulai)).toBeNull();
  });
  it("naik: 150.000 vs 100.000 = naik 50%", () => {
    const p = bandingkanMinggu(perHari, "2026-12-14", "2026-12-20", dataMulai);
    expect(p).toEqual({ arah: "naik", persen: 50 });
  });
  it("turun: minggu 7-13 Des (100.000) vs minggu 30 Nov-6 Des (300.000) = turun 67%", () => {
    const p = bandingkanMinggu(perHari, "2026-12-07", hariIni, dataMulai);
    expect(p).toEqual({ arah: "turun", persen: 67 });
  });
  it("minggu lalu tanpa belanja -> tidak ada badge (tidak membagi nol)", () => {
    expect(bandingkanMinggu(perHari, "2026-12-28", "2027-01-10", dataMulai)).toBeNull();
    expect(bandingkanMinggu(perHari, "2026-11-23", hariIni, dataMulai)).toBeNull();
  });
  it("minggu lalu di luar data yang dimuat -> tidak ada badge", () => {
    expect(bandingkanMinggu(perHari, "2025-12-22", hariIni, "2025-12-22")).toBeNull();
  });
  it("sama persis -> tidak ada badge", () => {
    const sama = totalPerHari([baris("2026-12-01", "a", 5000), baris("2026-12-08", "a", 5000)]);
    expect(bandingkanMinggu(sama, "2026-12-07", hariIni, dataMulai)).toBeNull();
  });
});

describe("skala dan tinggi batang", () => {
  it("skala = jatah x 1,3 bila lebih besar dari nilai tertinggi", () => {
    expect(skalaBatang(100_000, [20_000, 50_000])).toBe(130_000);
  });
  it("skala = nilai tertinggi bila melampaui jatah x 1,3", () => {
    expect(skalaBatang(100_000, [20_000, 200_000])).toBe(200_000);
  });
  it("tanpa jatah: skala = nilai tertinggi; semua nol -> 1 (tidak membagi nol)", () => {
    expect(skalaBatang(null, [30_000, 10_000])).toBe(30_000);
    expect(skalaBatang(null, [0, 0])).toBe(1);
  });
  it("tinggi batang proporsional, maksimum 150px", () => {
    expect(tinggiBatang(200_000, 200_000)).toBe(150);
    expect(tinggiBatang(100_000, 200_000)).toBe(75);
    expect(tinggiBatang(0, 200_000)).toBe(0);
  });
  it("batang kecil tetap terlihat (minimal 4px)", () => {
    expect(tinggiBatang(1, 1_000_000)).toBe(4);
  });
  it("garis jatah: jatah 100.000 pada skala 130.000 berada di 115px", () => {
    expect(tinggiBatang(100_000, 130_000)).toBe(115);
  });
});

describe("bulan: bilah dan total per kantong", () => {
  it("bilah berskala 130% dengan penanda 100% di ~76,9%", () => {
    const b = bilahLaporan(500_000, 1_000_000);
    expect(b.lebar).toBeCloseTo(38.46, 1);
    expect(b.penanda).toBeCloseTo(76.92, 1);
    expect(b.lewat).toBe(false);
  });
  it("tepat sebesar limit: aman, ujung bilah di penanda", () => {
    const b = bilahLaporan(1_000_000, 1_000_000);
    expect(b.lewat).toBe(false);
    expect(b.lebar).toBeCloseTo(b.penanda, 5);
  });
  it("lewat limit: lewat dan lebar dipotong di 100", () => {
    expect(bilahLaporan(1_000_001, 1_000_000).lewat).toBe(true);
    expect(bilahLaporan(5_000_000, 1_000_000).lebar).toBe(100);
  });
  it("limit 0: ada pemakaian = lewat; tidak ada = kosong", () => {
    expect(bilahLaporan(10, 0)).toMatchObject({ lebar: 100, lewat: true });
    expect(bilahLaporan(0, 0)).toMatchObject({ lebar: 0, lewat: false });
  });
  it("totalPerKantong hanya menghitung dalam rentang (batas inklusif)", () => {
    const b = [
      baris("2026-11-30", "a", 1),
      baris("2026-12-01", "a", 10),
      baris("2026-12-31", "a", 100),
      baris("2026-12-15", "b", 1000),
      baris("2027-01-01", "a", 10000),
    ];
    const t = totalPerKantong(b, "2026-12-01", "2026-12-31");
    expect(t.get("a")).toBe(110);
    expect(t.get("b")).toBe(1000);
  });
});

describe("pengeluaran pribadi anggota lain (tanpa kantong, hanya ke total)", () => {
  const lain = [
    { tanggal: "2026-12-18", jumlah: 7000 },
    { tanggal: "2026-12-19", jumlah: 200000 },
    { tanggal: "2026-12-19", jumlah: 30000 }, // dua baris tanggal sama dijumlahkan
  ];
  it("petaPribadiLain menjumlahkan per tanggal", () => {
    expect(petaPribadiLain(lain)).toEqual(
      new Map([
        ["2026-12-18", 7000],
        ["2026-12-19", 230000],
      ]),
    );
    expect(petaPribadiLain([])).toEqual(new Map());
  });
  it("tambahPribadiLain menambah ke total per hari tanpa mengubah peta asal", () => {
    const perHari = totalPerHari([
      baris("2026-12-19", "k1", 25000),
      baris("2026-12-17", "k1", 1000),
    ]);
    const hasil = tambahPribadiLain(perHari, petaPribadiLain(lain));
    expect(hasil.get("2026-12-19")).toBe(255000);
    expect(hasil.get("2026-12-18")).toBe(7000); // hari tanpa transaksi terlihat
    expect(hasil.get("2026-12-17")).toBe(1000);
    expect(perHari.get("2026-12-19")).toBe(25000); // asli tidak berubah
    expect(perHari.has("2026-12-18")).toBe(false);
  });
  it("angka per kantong TIDAK ikut berubah (totalPerKantong hanya dari baris terlihat)", () => {
    const b = [baris("2026-12-19", "k1", 25000)];
    expect(totalPerKantong(b, "2026-12-01", "2026-12-31")).toEqual(
      new Map([["k1", 25000]]),
    );
  });
  it("tanggalAdaData: hari yang hanya punya pribadi orang lain juga 'ada data'", () => {
    const b = [baris("2026-12-19", "k1", 25000)];
    expect(tanggalAdaData(b).has("2026-12-18")).toBe(false);
    expect(tanggalAdaData(b, petaPribadiLain(lain)).has("2026-12-18")).toBe(true);
    expect(tanggalAdaData(b, new Map([["2026-12-10", 0]])).has("2026-12-10")).toBe(false);
  });
  it("batang dibandingkan jatah memakai pembanding + pribadi orang lain", () => {
    const pembanding = new Set(["k1"]);
    const b = [baris("2026-12-19", "k1", 20000), baris("2026-12-19", "k2", 9999)];
    const dibanding = tambahPribadiLain(
      totalPerHari(b, pembanding),
      petaPribadiLain(lain),
    );
    expect(dibanding.get("2026-12-19")).toBe(250000); // k2 tidak ikut, pribadi ikut
  });
});
