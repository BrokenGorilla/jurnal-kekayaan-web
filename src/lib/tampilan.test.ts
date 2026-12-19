import { describe, expect, it } from "vitest";
import {
  inisial,
  kunciIkon,
  periodeTerparah,
  sisaHariBulan,
  statusKeseluruhan,
  susunDataKantong,
  urutPersenTertinggi,
  type DataKantong,
} from "@/lib/tampilan";

describe("kunciIkon", () => {
  it("memetakan sembilan nama kantong contoh", () => {
    expect(kunciIkon("Sewa/kontrakan")).toBe("rumah");
    expect(kunciIkon("Makan dan belanja dapur")).toBe("dapur");
    expect(kunciIkon("Transportasi")).toBe("mobil");
    expect(kunciIkon("Tabungan dan dana darurat")).toBe("tameng");
    expect(kunciIkon("Listrik, air, pulsa, internet")).toBe("listrik");
    expect(kunciIkon("Hiburan dan jajan")).toBe("makan");
    expect(kunciIkon("Sosial dan zakat")).toBe("hati");
    expect(kunciIkon("Lain-lain dan tak terduga")).toBe("payung");
    expect(kunciIkon("Kesehatan")).toBe("sehat");
  });
  it("mengabaikan huruf besar-kecil", () => {
    expect(kunciIkon("TRANSPORTASI")).toBe("mobil");
    expect(kunciIkon("kEsEhAtAn")).toBe("sehat");
  });
  it("kata kunci yang tidak dikenal -> dompet", () => {
    expect(kunciIkon("Pendidikan anak")).toBe("dompet");
    expect(kunciIkon("")).toBe("dompet");
  });
  it("aturan yang lebih atas menang bila dua kata kunci cocok", () => {
    expect(kunciIkon("Belanja kendaraan")).toBe("dapur");
  });
});

describe("inisial", () => {
  it("memberi satu huruf besar", () => {
    expect(inisial("budi")).toBe("B");
    expect(inisial("  sari")).toBe("S");
    expect(inisial("émile")).toBe("É");
  });
  it("kosong -> ?", () => {
    expect(inisial("")).toBe("?");
    expect(inisial("   ")).toBe("?");
  });
});

describe("sisaHariBulan", () => {
  it("menghitung hari ini sampai akhir bulan", () => {
    expect(sisaHariBulan("2026-12-19")).toBe(13);
    expect(sisaHariBulan("2026-12-31")).toBe(1);
    expect(sisaHariBulan("2026-12-01")).toBe(31);
  });
  it("tahu panjang Februari (kabisat dan bukan)", () => {
    expect(sisaHariBulan("2028-02-01")).toBe(29);
    expect(sisaHariBulan("2026-02-01")).toBe(28);
  });
});

const baris = (periode: DataKantong["periode"]): DataKantong => ({
  id: "x",
  nama: "x",
  variabel: true,
  periode,
});

describe("periodeTerparah", () => {
  it("memilih persen tertinggi di antara periode", () => {
    const hasil = periodeTerparah([
      { periode: "harian", terpakai: 10, limit: 100, status: "aman" },
      { periode: "mingguan", terpakai: 95, limit: 100, status: "dekat" },
      { periode: "bulanan", terpakai: 50, limit: 100, status: "aman" },
    ]);
    expect(hasil.periode).toBe("mingguan");
    expect(hasil.persen).toBe(95);
  });
  it("seri -> periode yang lebih pendek", () => {
    const hasil = periodeTerparah([
      { periode: "harian", terpakai: 50, limit: 100, status: "aman" },
      { periode: "bulanan", terpakai: 50, limit: 100, status: "aman" },
    ]);
    expect(hasil.periode).toBe("harian");
  });
});

describe("urutPersenTertinggi dan statusKeseluruhan", () => {
  const a = { ...baris([{ periode: "bulanan", terpakai: 10, limit: 100, status: "aman" }]), id: "a" };
  const b = { ...baris([{ periode: "bulanan", terpakai: 120, limit: 100, status: "lewat" }]), id: "b" };
  const c = { ...baris([{ periode: "bulanan", terpakai: 92, limit: 100, status: "dekat" }]), id: "c" };
  const d = { ...baris([{ periode: "bulanan", terpakai: 10, limit: 100, status: "aman" }]), id: "d" };
  it("mengurutkan dari persen tertinggi, seri tetap urutan semula", () => {
    expect(urutPersenTertinggi([a, b, c, d]).map((k) => k.id)).toEqual(["b", "c", "a", "d"]);
  });
  it("tidak mengubah daftar asli", () => {
    const asli = [a, b];
    urutPersenTertinggi(asli);
    expect(asli.map((k) => k.id)).toEqual(["a", "b"]);
  });
  it("status keseluruhan = yang terburuk", () => {
    expect(statusKeseluruhan([a, d])).toBe("aman");
    expect(statusKeseluruhan([a, c])).toBe("dekat");
    expect(statusKeseluruhan([a, c, b])).toBe("lewat");
    expect(statusKeseluruhan([])).toBe("aman");
  });
});

describe("susunDataKantong", () => {
  it("menggabungkan kantong dengan ringkasan; tanpa ringkasan = 0", () => {
    const hasil = susunDataKantong(
      [
        { id: "1", nama: "Makan", limit_bulanan: 1000, limit_harian: 30, limit_mingguan: 200, variabel: true },
        { id: "2", nama: "Sewa", limit_bulanan: 500, limit_harian: null, limit_mingguan: null, variabel: false },
      ],
      [{ kantong_id: "1", terpakai_harian: 10, terpakai_mingguan: 50, terpakai_bulanan: 400 }],
    );
    expect(hasil[0].periode.map((p) => p.periode)).toEqual(["harian", "mingguan", "bulanan"]);
    expect(hasil[0].periode[2].terpakai).toBe(400);
    expect(hasil[1].periode).toHaveLength(1);
    expect(hasil[1].periode[0].terpakai).toBe(0);
  });
});
