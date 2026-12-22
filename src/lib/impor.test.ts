import { describe, expect, it } from "vitest";
import {
  buatContohKotakMasuk,
  cocokkanKantong,
  normalisasiTeks,
  periksaAlamatSumber,
  periksaKataKunci,
  periksaNamaSumber,
  sarankanKataKunci,
  teksLencana,
} from "./impor";

const K1 = "11111111-1111-4111-8111-111111111111";
const K2 = "22222222-2222-4222-8222-222222222222";
const K3 = "33333333-3333-4333-8333-333333333333";

describe("normalisasiTeks", () => {
  it("huruf kecil, spasi beruntun jadi satu, tepi dipangkas", () => {
    expect(normalisasiTeks("  Toko   SINAR  Jaya ")).toBe("toko sinar jaya");
  });
});

describe("periksaKataKunci", () => {
  it("diubah ke huruf kecil dan dirapikan", () => {
    expect(periksaKataKunci("  Indo  Maret ")).toEqual({ nilai: "indo maret" });
  });
  it("menerima angka dan tanda . & ' / _ -", () => {
    expect(periksaKataKunci("7-Eleven")).toEqual({ nilai: "7-eleven" });
    expect(periksaKataKunci("A&W")).toEqual({ nilai: "a&w" });
  });
  it("1 karakter dan 41 karakter ditolak; 2 dan 40 diterima", () => {
    expect("galat" in periksaKataKunci("a")).toBe(true);
    expect("galat" in periksaKataKunci("a".repeat(41))).toBe(true);
    expect("nilai" in periksaKataKunci("ab")).toBe(true);
    expect("nilai" in periksaKataKunci("a".repeat(40))).toBe(true);
  });
  it("menolak karakter di luar daftar dan karakter tak terlihat", () => {
    expect("galat" in periksaKataKunci("toko<script>")).toBe(true);
    expect("galat" in periksaKataKunci("toko\u200bbaru")).toBe(true);
    expect("galat" in periksaKataKunci("toko\u0000")).toBe(true);
  });
  it("kosong ditolak", () => {
    expect("galat" in periksaKataKunci("   ")).toBe(true);
  });
});

describe("periksaNamaSumber", () => {
  it("1 sampai 40 karakter, dipangkas", () => {
    expect(periksaNamaSumber("  DANA ")).toEqual({ nilai: "DANA" });
    expect("galat" in periksaNamaSumber("   ")).toBe(true);
    expect("galat" in periksaNamaSumber("n".repeat(41))).toBe(true);
    expect("nilai" in periksaNamaSumber("n".repeat(40))).toBe(true);
  });
  it("menolak baris baru dan karakter tak terlihat", () => {
    expect("galat" in periksaNamaSumber("a\nb")).toBe(true);
    expect("galat" in periksaNamaSumber("a\u200bb")).toBe(true);
  });
});

describe("periksaAlamatSumber", () => {
  it("alamat lengkap dan domain saja diterima, diubah ke huruf kecil", () => {
    expect(periksaAlamatSumber(" No-Reply@Dana.ID ")).toEqual({ nilai: "no-reply@dana.id" });
    expect(periksaAlamatSumber("ovo.id")).toEqual({ nilai: "ovo.id" });
  });
  it("menolak yang bukan alamat", () => {
    for (const salah of ["bukan alamat", "a@b", "dana", "@dana.id", "a@@dana.id", "https://dana.id", ""]) {
      expect("galat" in periksaAlamatSumber(salah)).toBe(true);
    }
  });
  it("maksimal 120 karakter", () => {
    expect("galat" in periksaAlamatSumber("a".repeat(120) + ".id")).toBe(true);
  });
});

describe("cocokkanKantong", () => {
  const aturan = [
    { kata_kunci: "indomaret", kantong_id: K1 },
    { kata_kunci: "kopi", kantong_id: K2 },
    { kata_kunci: "kopi senandika", kantong_id: K3 },
  ];
  it("cocok bila kata kunci muncul di catatan, huruf besar kecil diabaikan", () => {
    expect(cocokkanKantong("Belanja di INDOMARET Point", aturan)).toBe(K1);
  });
  it("kata kunci terpanjang menang", () => {
    expect(cocokkanKantong("Kedai Kopi Senandika", aturan)).toBe(K3);
    expect(cocokkanKantong("Kopi susu", aturan)).toBe(K2);
  });
  it("sama panjang: yang lebih dulu di daftar", () => {
    const kembar = [
      { kata_kunci: "toko", kantong_id: K2 },
      { kata_kunci: "toko", kantong_id: K1 },
    ];
    expect(cocokkanKantong("toko x", kembar)).toBe(K2);
  });
  it("tidak ada yang cocok, catatan kosong, atau tanpa aturan: null", () => {
    expect(cocokkanKantong("Warung Bu Sari", aturan)).toBeNull();
    expect(cocokkanKantong(null, aturan)).toBeNull();
    expect(cocokkanKantong("   ", aturan)).toBeNull();
    expect(cocokkanKantong("indomaret", [])).toBeNull();
  });
  it("spasi beruntun di catatan tidak menghalangi kata kunci bersepasi", () => {
    expect(cocokkanKantong("Kedai   Kopi    Senandika", aturan)).toBe(K3);
  });
});

describe("sarankanKataKunci", () => {
  it("catatan yang sah dijadikan usulan; yang tidak sah atau kosong jadi kosong", () => {
    expect(sarankanKataKunci("Warung Bu Sari")).toBe("warung bu sari");
    expect(sarankanKataKunci("Bayar <b>")).toBe("");
    expect(sarankanKataKunci(null)).toBe("");
    expect(sarankanKataKunci("x".repeat(60))).toBe("");
  });
});

describe("teksLencana", () => {
  it("angka biasa, dan 99+ bila lebih dari 99", () => {
    expect(teksLencana(0)).toBe("0");
    expect(teksLencana(99)).toBe("99");
    expect(teksLencana(100)).toBe("99+");
  });
});

describe("buatContohKotakMasuk", () => {
  const baris = buatContohKotakMasuk("2026-03-01");
  it("empat baris tanpa kantong, tanggal tidak melewati hari ini", () => {
    expect(baris).toHaveLength(4);
    expect(baris.every((b) => b.kantong_id === null)).toBe(true);
    expect(baris.every((b) => b.tanggal <= "2026-03-01")).toBe(true);
  });
  it("tanggal mundur lintas bulan benar", () => {
    expect(baris.map((b) => b.tanggal)).toEqual(["2026-03-01", "2026-03-01", "2026-02-28", "2026-02-27"]);
  });
  it("sidik jari unik, sah menurut database, dan memuat tanggal hari ini", () => {
    const kunci = baris.map((b) => b.kunci);
    expect(new Set(kunci).size).toBe(4);
    for (const k of kunci) expect(k).toMatch(/^[A-Za-z0-9:_.-]{8,120}$/);
    expect(kunci[0]).toContain("2026-03-01");
  });
  it("jumlah dan catatan memenuhi aturan transaksi", () => {
    for (const b of baris) {
      expect(b.jumlah).toBeGreaterThan(0);
      expect(b.jumlah).toBeLessThanOrEqual(1_000_000_000);
      expect(Array.from(b.catatan ?? "").length).toBeLessThanOrEqual(100);
    }
  });
});
