import { describe, expect, it } from "vitest";
import {
  bacaNominalSel,
  bacaSheetTransaksi,
  bacaTanggalSel,
  bagiKelompok,
  rapikanCatatan,
} from "./sheet";

const HEADER = [
  "Tanggal","Waktu","Periode","Sumber","Jenis","Kategori","Rincian",
  "Merchant / Tujuan","Nominal","Metode","Status","Subjek Email","Catatan","ID Pesan",
];
// 2026-12-20 = nomor seri 46376 (46023 = 2026-01-01).
const SERI = 46376;
const K = [{ id: "k-makan", nama: "Makan" }, { id: "k-lain", nama: "Lain-lain" }];
const OPSI = { hariIni: "2026-12-22", kantong: K };

function baris(o: Partial<Record<string, string | number>> = {}) {
  const dasar: Record<string, string | number> = {
    Tanggal: SERI, Waktu: "10:00", Periode: 202612, Sumber: "DANA", Jenis: "Pengeluaran",
    Kategori: "Makan", Rincian: "Makan siang", "Merchant / Tujuan": "Warung Bu Sari",
    Nominal: 23500, Metode: "QRIS", Status: "Otomatis", "Subjek Email": "x", Catatan: "",
    "ID Pesan": "18c3f2a9b1d4e5f6", ...o,
  };
  return HEADER.map((h) => dasar[h]);
}

describe("bacaTanggalSel", () => {
  it("nomor seri Sheets", () => {
    expect(bacaTanggalSel(SERI)).toBe("2026-12-20");
    expect(bacaTanggalSel(46023.75)).toBe("2026-01-01");
  });
  it("teks ISO, Indonesia, dan Inggris", () => {
    expect(bacaTanggalSel("2026-12-20")).toBe("2026-12-20");
    expect(bacaTanggalSel("5 Des 2026")).toBe("2026-12-05");
    expect(bacaTanggalSel("05 Dec 2026")).toBe("2026-12-05");
    expect(bacaTanggalSel("17 Agustus 2026")).toBe("2026-08-17");
  });
  it("menolak tanggal mustahil dan sampah", () => {
    expect(bacaTanggalSel("31 Feb 2026")).toBeNull();
    expect(bacaTanggalSel("kemarin")).toBeNull();
    expect(bacaTanggalSel(null)).toBeNull();
    expect(bacaTanggalSel(0)).toBeNull();
  });
});

describe("bacaNominalSel", () => {
  it("angka dan teks Rupiah", () => {
    expect(bacaNominalSel(23500)).toBe(23500);
    expect(bacaNominalSel(23500.4)).toBe(23500);
    expect(bacaNominalSel("Rp1.500.000")).toBe(1500000);
  });
  it("menolak nol, negatif, terlalu besar, bukan angka", () => {
    for (const x of [0, -5, 2e9, NaN, "abc", "", null, "25.5"]) {
      expect(bacaNominalSel(x as never)).toBeNull();
    }
  });
});

describe("rapikanCatatan", () => {
  it("merapikan spasi, membuang karakter tak terlihat, memotong 100", () => {
    expect(rapikanCatatan("  Warung \n Bu\u200bSari ")).toBe("Warung Bu Sari");
    expect(Array.from(rapikanCatatan("a".repeat(150))!)).toHaveLength(100);
    expect(rapikanCatatan("   ")).toBeNull();
    expect(rapikanCatatan(null)).toBeNull();
  });
});

describe("bacaSheetTransaksi", () => {
  it("header tak lengkap: galat yang menyebut kolomnya", () => {
    const h = bacaSheetTransaksi([["Tanggal", "Jenis"], []], OPSI);
    expect("galatHeader" in h && h.galatHeader).toContain("nominal, id pesan");
    expect("galatHeader" in bacaSheetTransaksi([], OPSI)).toBe(true);
  });

  it("baris pengeluaran sah menjadi baris impor, kategori cocok langsung ke kantong", () => {
    const h = bacaSheetTransaksi([HEADER, baris()], OPSI);
    expect("baris" in h && h.baris).toEqual([
      {
        kunci: "gs-18c3f2a9b1d4e5f6", tanggal: "2026-12-20", jumlah: 23500,
        catatan: "Warung Bu Sari", sumber: "DANA", kantong_id: "k-makan",
      },
    ]);
  });

  it("kategori tak dikenal: kantong null; merchant kosong: pakai Rincian", () => {
    const h = bacaSheetTransaksi(
      [HEADER, baris({ Kategori: "Rumah", "Merchant / Tujuan": "", Rincian: "Token listrik" })],
      OPSI,
    );
    if (!("baris" in h)) throw new Error("harus berhasil");
    expect(h.baris[0].kantong_id).toBeNull();
    expect(h.baris[0].catatan).toBe("Token listrik");
  });

  it("urutan kolom bebas, nama header tak peka huruf", () => {
    const acak = ["id pesan", "NOMINAL", "jenis", "Tanggal"];
    const h = bacaSheetTransaksi([acak, ["abcdefgh12", 5000, "pengeluaran", SERI]], OPSI);
    expect("baris" in h && h.baris[0]).toMatchObject({ kunci: "gs-abcdefgh12", jumlah: 5000, catatan: null });
  });

  it("melewati dan menghitung: bukan pengeluaran, duplikat, ID/tanggal/nominal buruk, sebelum mulai", () => {
    const h = bacaSheetTransaksi(
      [
        HEADER,
        baris({ Jenis: "Pemasukan", "ID Pesan": "masuk00001" }),
        baris({ Jenis: "Transfer Internal", "ID Pesan": "trf0000001" }),
        baris({ Status: "Duplikat", "ID Pesan": "dup0000001" }),
        baris({ "ID Pesan": "" }),
        baris({ "ID Pesan": "ada spasi di sini" }),
        baris({ "ID Pesan": "tgl0000001", Tanggal: "bukan tanggal" }),
        baris({ "ID Pesan": "msd0000001", Tanggal: 99999 }),
        baris({ "ID Pesan": "nom0000001", Nominal: 0 }),
        baris({ "ID Pesan": "lama000001", Tanggal: 46300 }), // 2026-10-05
        baris({ "ID Pesan": "oke0000001" }),
        HEADER.map(() => ""), // baris kosong diabaikan
      ],
      { ...OPSI, mulaiDari: "2026-12-01" },
    );
    if (!("baris" in h)) throw new Error("harus berhasil");
    expect(h.baris.map((b) => b.kunci)).toEqual(["gs-oke0000001"]);
    expect(h.dilewati).toEqual({
      bukan_pengeluaran: 2, duplikat: 1, id_tidak_valid: 2,
      tanggal_tidak_valid: 2, sebelum_tanggal_mulai: 1, nominal_tidak_valid: 1,
    });
  });

  it("tanggal di masa depan ditolak", () => {
    const h = bacaSheetTransaksi([HEADER, baris({ Tanggal: SERI + 10 })], OPSI);
    expect("dilewati" in h && h.dilewati.tanggal_tidak_valid).toBe(1);
  });

  it("ID Pesan kembar dalam satu Sheet hanya diambil sekali", () => {
    const h = bacaSheetTransaksi([HEADER, baris(), baris()], OPSI);
    expect("baris" in h && h.baris).toHaveLength(1);
    expect("dilewati" in h && h.dilewati.duplikat).toBe(1);
  });

  it("kunci hasil selalu lolos aturan database", () => {
    const h = bacaSheetTransaksi([HEADER, baris({ "ID Pesan": "a".repeat(117) }), baris({ "ID Pesan": "abcde" })], OPSI);
    if (!("baris" in h)) throw new Error("harus berhasil");
    for (const b of h.baris) expect(b.kunci).toMatch(/^[A-Za-z0-9:_.-]{8,120}$/);
    expect(h.baris).toHaveLength(2);
  });
});

describe("bagiKelompok", () => {
  it("memecah per 200", () => {
    const k = bagiKelompok(Array.from({ length: 450 }, (_, i) => i));
    expect(k.map((x) => x.length)).toEqual([200, 200, 50]);
    expect(bagiKelompok([])).toEqual([]);
  });
});
