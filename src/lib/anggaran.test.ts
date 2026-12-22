import { describe, expect, it } from "vitest";
import {
  hitungStatus,
  persenTerpakai,
  ringkasPeringatan,
  susunPeriode,
} from "./anggaran";

describe("hitungStatus", () => {
  it("tepat 100% (jatah habis) belum melebihi limit", () => {
    expect(hitungStatus(100, 100)).toBe("dekat");
  });
  it("lebih satu rupiah dari limit = melebihi", () => {
    expect(hitungStatus(101, 100)).toBe("lewat");
  });
  it("batas 90% persis = mendekati; 89 = aman", () => {
    expect(hitungStatus(90, 100)).toBe("dekat");
    expect(hitungStatus(89, 100)).toBe("aman");
  });
  it("limit 0: pemakaian apa pun melebihi, tanpa pemakaian aman", () => {
    expect(hitungStatus(1, 0)).toBe("lewat");
    expect(hitungStatus(0, 0)).toBe("aman");
  });
});

describe("persenTerpakai", () => {
  it("dibulatkan ke bawah dan tidak dipotong di 100", () => {
    expect(persenTerpakai(899, 1000)).toBe(89);
    expect(persenTerpakai(2310, 1000)).toBe(231);
  });
});

describe("susunPeriode dan ringkasPeringatan", () => {
  const dasar = {
    variabel: true,
    limit_bulanan: 300,
    limit_harian: 10,
    limit_mingguan: 70,
    terpakai_mingguan: 0,
    terpakai_bulanan: 0,
  };
  it("harian lewat saja memicu 'lewat' hanya di harian", () => {
    const r = ringkasPeringatan(susunPeriode({ ...dasar, terpakai_harian: 25 }));
    expect(r.status).toBe("lewat");
    expect(r.pemicu).toEqual(["harian"]);
  });
  it("harian tepat di limit tidak melebihi", () => {
    const r = ringkasPeringatan(susunPeriode({ ...dasar, terpakai_harian: 10 }));
    expect(r.status).toBe("dekat");
  });
});
