import { describe, expect, it } from "vitest";
import { angkaDetail, KATA_STATUS_DETAIL, susunLaju } from "@/lib/detail-kantong";
import type { BarisHarian } from "@/lib/laporan";

const K = "11111111-1111-4111-8111-111111111111";
const b = (tanggal: string, jumlah: number, banyak = 1): BarisHarian => ({
  tanggal,
  kantong_id: K,
  jumlah,
  banyak_transaksi: banyak,
});

describe("susunLaju", () => {
  it("menjumlahkan berjalan per hari sampai hari ini", () => {
    const l = susunLaju("2026-12-05", 310000, [
      b("2026-12-01", 10000),
      b("2026-12-03", 20000, 2),
      b("2026-12-05", 5000),
    ]);
    expect(l.hariTotal).toBe(31);
    expect(l.hariBerjalan).toBe(5);
    expect(l.kumulatif).toEqual([10000, 10000, 30000, 30000, 35000]);
    expect(l.banyakTransaksi).toBe(4);
  });

  it("garis ideal hari ini = limit dibagi rata sepanjang bulan", () => {
    const l = susunLaju("2026-12-10", 310000, []);
    expect(l.idealHariIni).toBe(100000);
  });

  it("mengabaikan baris bulan lain", () => {
    const l = susunLaju("2026-12-02", 100000, [
      b("2026-11-30", 99999),
      b("2026-12-01", 1000),
    ]);
    expect(l.kumulatif).toEqual([1000, 1000]);
    expect(l.banyakTransaksi).toBe(1);
  });

  it("tanpa transaksi: semua nol dan sumbu tidak nol", () => {
    const l = susunLaju("2026-12-03", 0, []);
    expect(l.kumulatif).toEqual([0, 0, 0]);
    expect(l.maksY).toBe(1);
  });

  it("sumbu tegak memuat limit, dan pemakaian bila melampaui limit", () => {
    expect(susunLaju("2026-12-02", 50000, [b("2026-12-01", 1000)]).maksY).toBe(50000);
    expect(susunLaju("2026-12-02", 50000, [b("2026-12-01", 80000)]).maksY).toBe(80000);
  });

  it("Februari kabisat dan bukan kabisat", () => {
    expect(susunLaju("2028-02-10", 1000, []).hariTotal).toBe(29);
    expect(susunLaju("2027-02-10", 1000, []).hariTotal).toBe(28);
  });

  it("jumlah dari database (teks angka besar) tetap dijumlah sebagai angka", () => {
    const l = susunLaju("2026-12-01", 10, [
      { ...b("2026-12-01", 0), jumlah: "7" as unknown as number },
    ]);
    expect(l.kumulatif).toEqual([7]);
  });
});

describe("angkaDetail", () => {
  it("rata-rata per hari dibagi hari yang sudah berjalan", () => {
    expect(angkaDetail("2026-12-10", 100000, 500000).rataPerHari).toBe(10000);
  });
  it("aman per hari = sisa dibagi sisa hari bulan (hari ini ikut)", () => {
    // 19 Desember: sisa hari = 13; sisa 400.000 -> 30.769 (ke bawah)
    expect(angkaDetail("2026-12-19", 100000, 500000).amanPerHari).toBe(30769);
  });
  it("hari terakhir bulan: sisa hari = 1", () => {
    expect(angkaDetail("2026-12-31", 100000, 130000).amanPerHari).toBe(30000);
  });
  it("limit habis atau lewat: tidak ada jatah aman, sisa negatif", () => {
    expect(angkaDetail("2026-12-19", 500000, 500000)).toMatchObject({
      sisa: 0,
      amanPerHari: null,
    });
    expect(angkaDetail("2026-12-19", 600000, 500000)).toMatchObject({
      sisa: -100000,
      amanPerHari: null,
    });
  });
});

describe("KATA_STATUS_DETAIL", () => {
  it("memetakan tiga status", () => {
    expect(KATA_STATUS_DETAIL).toEqual({
      aman: "Aman",
      dekat: "Ngebut",
      lewat: "Jebol",
    });
  });
});
