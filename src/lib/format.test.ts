import { describe, expect, it } from "vitest";
import {
  bacaRupiah,
  formatJam,
  formatRupiah,
  pesanGalatRupiah,
  periksaRupiah,
} from "@/lib/format";

// Tes untuk pembaca angka Rupiah. Tujuannya: angka yang diketik pengguna tidak
// pernah DIAM-DIAM berubah arti (mis. "25.5" dibaca Rp255).

describe("bacaRupiah: yang DITERIMA", () => {
  it.each([
    ["1.500.000", 1_500_000], // titik ribuan yang sah
    ["1500000", 1_500_000], // angka polos
    ["Rp 1.500.000", 1_500_000], // awalan Rp + spasi
    ["rp1500000", 1_500_000], // huruf kecil juga boleh
    ["  25000  ", 25_000], // spasi di ujung diabaikan
    ["25.000", 25_000],
    ["999", 999],
    ["1.000.000.000", 1_000_000_000],
    ["0", 0], // nol terbaca sebagai 0 (penolakan "harus > 0" ada di aksi transaksi)
  ])("%j -> %d", (teks, angka) => {
    expect(bacaRupiah(teks)).toBe(angka);
  });
});

describe("bacaRupiah: yang DITOLAK (tidak boleh diam-diam diubah)", () => {
  it.each([
    ["25.5", "pecahan"],
    ["25.50", "pecahan"],
    ["12.50", "pecahan"],
    ["12,50", "pecahan"],
    ["1.50", "pecahan"], // kelompok 2 angka bukan ribuan
    ["1.5000", "pecahan"], // kelompok 4 angka bukan ribuan
    ["1.500.00", "pecahan"],
    ["1.500,50", "pecahan"], // koma desimal gaya Indonesia
    ["1,500.50", "pecahan"],
    ["0.500", "pecahan"], // mirip 0,5 -> ditolak, bukan dibaca 500
    [".500", "pecahan"],
    ["25.", "pecahan"],
    ["", "kosong"],
    ["   ", "kosong"],
    ["Rp", "kosong"],
    ["abc", "bukan_angka"],
    ["12abc", "bukan_angka"],
    ["1 500 000", "bukan_angka"], // spasi di tengah angka
    ["١٢٣", "bukan_angka"], // angka Arab-Hindi
    ["-5000", "negatif"],
    ["-0", "negatif"],
    ["Rp -5.000", "negatif"],
    ["99999999999999", "terlalu_besar"], // 14 angka
    ["1.000.000.000.001", "terlalu_besar"], // di atas 1 triliun
  ])("%j ditolak karena %s", (teks, alasan) => {
    expect(bacaRupiah(teks)).toBeNull();
    expect(periksaRupiah(teks)).toEqual({ alasan });
  });
});

describe("pesanGalatRupiah", () => {
  it("memakai bahasa Indonesia dan menyebut nama isian", () => {
    expect(pesanGalatRupiah("kosong", "Jumlah")).toBe("Jumlah belum diisi.");
    expect(pesanGalatRupiah("negatif", "Jumlah")).toContain("tidak boleh negatif");
    expect(pesanGalatRupiah("bukan_angka", "Limit bulanan")).toContain("Limit bulanan");
    expect(pesanGalatRupiah("terlalu_besar", "Jumlah")).toContain("terlalu besar");
  });

  it("pesan pecahan menjelaskan aturan titik dan koma", () => {
    const pesan = pesanGalatRupiah("pecahan", "Jumlah");
    expect(pesan).toContain("bilangan bulat");
    expect(pesan).toContain("pemisah ribuan");
    expect(pesan).toContain("25.5");
  });
});

describe("formatRupiah", () => {
  it("menulis titik ribuan", () => {
    expect(formatRupiah(1_500_000)).toBe("Rp1.500.000");
    expect(formatRupiah(0)).toBe("Rp0");
  });

  it("hasilnya bisa dibaca balik oleh bacaRupiah", () => {
    for (const n of [0, 7, 999, 1000, 25_000, 1_234_567, 1_000_000_000]) {
      expect(bacaRupiah(formatRupiah(n))).toBe(n);
    }
  });
});

describe("formatJam (zona Jakarta)", () => {
  it("mengubah UTC ke WIB (+7)", () => {
    expect(formatJam("2026-12-19T03:15:00Z")).toBe("10.15");
  });
  it("lintas tengah malam: 17.30 UTC = 00.30 WIB hari berikutnya", () => {
    expect(formatJam("2026-12-18T17:30:00Z")).toBe("00.30");
  });
});
