import { describe, expect, it } from "vitest";
import {
  bacaCentang,
  kolomYangBerubah,
  periksaJumlah,
  periksaPribadi,
  susunPerubahan,
  type NilaiTransaksi,
} from "@/lib/transaksi";

const HARI_INI = "2026-12-19";
const KANTONG_A = "33333332-3333-4333-8333-333333333333";
const KANTONG_B = "33333336-3333-4333-8333-333333333333";

const asal: NilaiTransaksi = {
  kantong_id: KANTONG_A,
  jumlah: 32000,
  catatan: "Makan siang",
  tanggal: "2026-12-18",
  pribadi: false,
};
// Isian lembar yang tidak diubah pengguna (sama dengan asal).
const sama = {
  kantong_id: KANTONG_A,
  jumlah: "32000",
  catatan: "Makan siang",
  tanggal: "2026-12-18",
};

describe("kolomYangBerubah: hanya kolom yang beda dari nilai saat lembar dibuka", () => {
  it("tidak ada yang diubah -> kosong", () => {
    expect(kolomYangBerubah(asal, sama)).toEqual({});
  });
  it("hanya kantong diubah -> hanya kantong_id", () => {
    expect(kolomYangBerubah(asal, { ...sama, kantong_id: KANTONG_B })).toEqual({
      kantong_id: KANTONG_B,
    });
  });
  it("hanya tanggal diubah -> hanya tanggal", () => {
    expect(kolomYangBerubah(asal, { ...sama, tanggal: "2026-11-18" })).toEqual({
      tanggal: "2026-11-18",
    });
  });
  it("hanya jumlah diubah -> hanya jumlah", () => {
    expect(kolomYangBerubah(asal, { ...sama, jumlah: "35000" })).toEqual({
      jumlah: "35000",
    });
  });
  it("hanya catatan diubah -> hanya catatan", () => {
    expect(kolomYangBerubah(asal, { ...sama, catatan: "Makan malam" })).toEqual({
      catatan: "Makan malam",
    });
  });
  it("catatan dikosongkan -> catatan dikirim sebagai teks kosong (artinya hapus catatan)", () => {
    expect(kolomYangBerubah(asal, { ...sama, catatan: "" })).toEqual({ catatan: "" });
  });
  it("catatan asal kosong (null) dan tetap kosong -> tidak dikirim", () => {
    expect(
      kolomYangBerubah({ ...asal, catatan: null }, { ...sama, catatan: "  " }),
    ).toEqual({});
  });
  it("spasi di ujung angka tidak dianggap perubahan", () => {
    expect(kolomYangBerubah(asal, { ...sama, jumlah: " 32000 " })).toEqual({});
  });
  it("dua kolom diubah sekaligus -> keduanya saja", () => {
    expect(
      kolomYangBerubah(asal, { ...sama, kantong_id: KANTONG_B, tanggal: "2026-12-01" }),
    ).toEqual({ kantong_id: KANTONG_B, tanggal: "2026-12-01" });
  });
});

describe("susunPerubahan: hanya memeriksa dan menyusun kolom yang dikirim", () => {
  it("kantong saja -> hanya kantong_id", () => {
    expect(susunPerubahan({ kantong_id: KANTONG_B }, HARI_INI)).toEqual({
      perubahan: { kantong_id: KANTONG_B },
    });
  });
  it("tanggal saja -> hanya tanggal", () => {
    expect(susunPerubahan({ tanggal: "2026-11-18" }, HARI_INI)).toEqual({
      perubahan: { tanggal: "2026-11-18" },
    });
  });
  it("jumlah saja -> angka bulat", () => {
    expect(susunPerubahan({ jumlah: "Rp 35.000" }, HARI_INI)).toEqual({
      perubahan: { jumlah: 35000 },
    });
  });
  it("catatan kosong -> null (hapus catatan)", () => {
    expect(susunPerubahan({ catatan: "  " }, HARI_INI)).toEqual({
      perubahan: { catatan: null },
    });
  });
  it("tidak ada kolom -> galat 'Tidak ada yang diubah.'", () => {
    expect(susunPerubahan({}, HARI_INI)).toEqual({ galat: "Tidak ada yang diubah." });
  });
  it("kolom yang tidak dikirim TIDAK diperiksa (jumlah tak sah tidak mengganggu ubah tanggal)", () => {
    const hasil = susunPerubahan({ tanggal: "2026-11-18" }, HARI_INI);
    expect("perubahan" in hasil && Object.keys(hasil.perubahan)).toEqual(["tanggal"]);
  });
  it("tetap menolak isian tak sah, dengan pesan yang sama seperti sebelumnya", () => {
    expect(susunPerubahan({ tanggal: "2026-12-20" }, HARI_INI)).toEqual({
      galat: "Tanggal tidak boleh di masa depan (menurut waktu Jakarta).",
    });
    expect(susunPerubahan({ tanggal: "2026-02-30" }, HARI_INI)).toEqual({
      galat: "Tanggal tidak valid. Pilih tanggal dari kalender.",
    });
    expect(susunPerubahan({ tanggal: "1999-12-31" }, HARI_INI)).toEqual({
      galat: "Tanggal tidak boleh sebelum tahun 2000.",
    });
    expect(susunPerubahan({ kantong_id: "bukan-uuid" }, HARI_INI)).toEqual({
      galat: "Pilih kantong terlebih dahulu.",
    });
    expect(susunPerubahan({ jumlah: "0" }, HARI_INI)).toEqual({
      galat: "Jumlah harus lebih dari Rp0.",
    });
    expect(susunPerubahan({ jumlah: "25.5" }, HARI_INI)).toHaveProperty("galat");
    expect(susunPerubahan({ catatan: "a\nb" }, HARI_INI)).toEqual({
      galat: "Catatan maksimal 100 karakter, tanpa baris baru atau karakter tak terlihat.",
    });
  });
  it("jumlah raksasa memakai pesan batas per transaksi", () => {
    expect(periksaJumlah("1000000001")).toEqual({
      galat: "Jumlah terlalu besar. Paling besar Rp1.000.000.000 per transaksi.",
    });
  });
});

describe("transaksi pribadi: penanda hanya ikut dikirim bila berubah", () => {
  it("periksaPribadi hanya menerima teks true atau false", () => {
    expect(periksaPribadi("true")).toEqual({ nilai: true });
    expect(periksaPribadi("false")).toEqual({ nilai: false });
    for (const x of ["", "on", "1", "TRUE", "ya", " true"]) {
      expect(periksaPribadi(x)).toHaveProperty("galat");
    }
  });
  it("bacaCentang: hanya 'on' dari kotak centang yang dihitung", () => {
    expect(bacaCentang("on")).toBe(true);
    for (const x of ["", "off", "true", "1"]) expect(bacaCentang(x)).toBe(false);
  });
  it("susunPerubahan memuat pribadi sebagai boolean, dan sendirian cukup", () => {
    expect(susunPerubahan({ pribadi: "true" }, HARI_INI)).toEqual({
      perubahan: { pribadi: true },
    });
    expect(susunPerubahan({ pribadi: "false", jumlah: "5000" }, HARI_INI)).toEqual({
      perubahan: { pribadi: false, jumlah: 5000 },
    });
    expect(susunPerubahan({ pribadi: "mungkin" }, HARI_INI)).toHaveProperty("galat");
  });
  it("kolomYangBerubah: pribadi tidak dikirim bila sama, atau bila tidak disebut", () => {
    expect(kolomYangBerubah(asal, { ...sama, pribadi: false })).toEqual({});
    expect(kolomYangBerubah(asal, sama)).toEqual({});
    expect(kolomYangBerubah(asal, { ...sama, pribadi: true })).toEqual({
      pribadi: "true",
    });
    expect(
      kolomYangBerubah({ ...asal, pribadi: true }, { ...sama, pribadi: false }),
    ).toEqual({ pribadi: "false" });
  });
});
