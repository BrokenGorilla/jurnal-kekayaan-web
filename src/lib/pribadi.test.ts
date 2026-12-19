import { describe, expect, it } from "vitest";
import {
  CATATAN_ANGKA_KANTONG,
  PETUNJUK_PRIBADI,
  teksPribadiLain,
} from "@/lib/pribadi";

describe("teks transaksi pribadi", () => {
  it("catatan angka kantong menyebut bahwa angka bisa berbeda antar anggota", () => {
    expect(CATATAN_ANGKA_KANTONG).toContain("berbeda antar anggota");
    expect(CATATAN_ANGKA_KANTONG).toContain("total");
  });
  it("petunjuk pencatat jujur: tanggal dan jumlah tetap terlihat anggota lain", () => {
    expect(PETUNJUK_PRIBADI).toContain("tanggal dan jumlahnya");
  });
  it("teksPribadiLain memuat jumlah dan menyebut tanpa rincian", () => {
    expect(teksPribadiLain("Rp230.000")).toBe(
      "Termasuk Rp230.000 pengeluaran pribadi anggota lain (tanpa rincian)",
    );
  });
});
