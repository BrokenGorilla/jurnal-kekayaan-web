import { describe, expect, it } from "vitest";
import { kolomKantongBerubah, susunPerubahanKantong } from "@/lib/kantong";

const ASAL = { nama: "Makan", ikon: null, limit_bulanan: 1350000, variabel: true };

describe("susunPerubahanKantong (hanya kolom yang dikirim)", () => {
  it("hanya nama", () => {
    expect(susunPerubahanKantong({ nama: "  Makan keluarga " })).toEqual({
      perubahan: { nama: "Makan keluarga" },
    });
  });
  it("hanya limit (angka)", () => {
    expect(susunPerubahanKantong({ limit_bulanan: "1500000" })).toEqual({
      perubahan: { limit_bulanan: 1500000 },
    });
  });
  it("hanya variabel: ya / tidak", () => {
    expect(susunPerubahanKantong({ variabel: "ya" })).toEqual({
      perubahan: { variabel: true },
    });
    expect(susunPerubahanKantong({ variabel: "tidak" })).toEqual({
      perubahan: { variabel: false },
    });
  });
  it("ikon: kunci yang dikenal, atau kosong = otomatis (null)", () => {
    expect(susunPerubahanKantong({ ikon: "mobil" })).toEqual({
      perubahan: { ikon: "mobil" },
    });
    expect(susunPerubahanKantong({ ikon: "" })).toEqual({
      perubahan: { ikon: null },
    });
  });
  it("ikon yang tidak dikenal ditolak", () => {
    expect("galat" in susunPerubahanKantong({ ikon: "roket" })).toBe(true);
    expect("galat" in susunPerubahanKantong({ ikon: "MOBIL" })).toBe(true);
    expect("galat" in susunPerubahanKantong({ ikon: "mobil; drop" })).toBe(true);
  });
  it("tidak ada kolom: ditolak", () => {
    expect(susunPerubahanKantong({})).toEqual({ galat: "Tidak ada yang diubah." });
  });
  it("nama kosong atau terlalu panjang ditolak", () => {
    expect("galat" in susunPerubahanKantong({ nama: "   " })).toBe(true);
    expect("galat" in susunPerubahanKantong({ nama: "a".repeat(61) })).toBe(true);
  });
  it("limit bukan angka bulat ditolak", () => {
    expect("galat" in susunPerubahanKantong({ limit_bulanan: "12,5" })).toBe(true);
    expect("galat" in susunPerubahanKantong({ limit_bulanan: "" })).toBe(true);
    expect("galat" in susunPerubahanKantong({ limit_bulanan: "-5" })).toBe(true);
  });
  it("nilai variabel aneh ditolak", () => {
    expect("galat" in susunPerubahanKantong({ variabel: "on" })).toBe(true);
  });
  it("kolom yang valid tidak menyelamatkan kolom yang tidak valid", () => {
    expect(
      "galat" in susunPerubahanKantong({ nama: "Baru", limit_bulanan: "abc" }),
    ).toBe(true);
  });
});

describe("kolomKantongBerubah", () => {
  const sama = { nama: "Makan", limit_bulanan: "1350000", variabel: true, ikon: "" };
  it("tidak ada yang berubah -> kosong", () => {
    expect(kolomKantongBerubah(ASAL, sama)).toEqual({});
  });
  it("ikon dipilih: hanya ikon yang dikirim; kembali ke otomatis = teks kosong", () => {
    expect(kolomKantongBerubah(ASAL, { ...sama, ikon: "mobil" })).toEqual({ ikon: "mobil" });
    expect(
      kolomKantongBerubah({ ...ASAL, ikon: "mobil" }, { ...sama, ikon: "" }),
    ).toEqual({ ikon: "" });
    expect(
      kolomKantongBerubah({ ...ASAL, ikon: "mobil" }, { ...sama, ikon: "mobil" }),
    ).toEqual({});
  });
  it("hanya nama berubah", () => {
    expect(kolomKantongBerubah(ASAL, { ...sama, nama: "Makan siang" })).toEqual({
      nama: "Makan siang",
    });
  });
  it("hanya limit berubah", () => {
    expect(kolomKantongBerubah(ASAL, { ...sama, limit_bulanan: "1400000" })).toEqual({
      limit_bulanan: "1400000",
    });
  });
  it("hanya variabel berubah", () => {
    expect(kolomKantongBerubah(ASAL, { ...sama, variabel: false })).toEqual({
      variabel: "tidak",
    });
    expect(
      kolomKantongBerubah({ ...ASAL, variabel: false }, { ...sama, variabel: true }),
    ).toEqual({ variabel: "ya" });
  });
  it("spasi di ujung nama tidak dianggap berubah", () => {
    expect(kolomKantongBerubah(ASAL, { ...sama, nama: " Makan " })).toEqual({});
  });
});
