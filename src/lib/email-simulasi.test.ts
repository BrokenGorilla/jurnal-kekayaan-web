import { describe, expect, it } from "vitest";
import {
  buatEmailSimulasi,
  nilaiAwalDariEmail,
  sudahDitarik,
  tambahHari,
  tebakKantong,
} from "@/lib/email-simulasi";
import { catatanValid } from "@/lib/konstanta";
import { periksaCatatan, periksaJumlah, periksaTanggal } from "@/lib/transaksi";
import { hariIniWib, tanggalNyata } from "@/lib/waktu";

const HARI_INI = "2026-12-19";

// Sembilan kantong contoh aplikasi (nama sama dengan pakai_contoh_kantong).
const KANTONG = [
  { id: "k1", nama: "Sewa/kontrakan" },
  { id: "k2", nama: "Makan dan belanja dapur" },
  { id: "k3", nama: "Transportasi" },
  { id: "k4", nama: "Tabungan dan dana darurat" },
  { id: "k5", nama: "Listrik, air, pulsa, internet" },
  { id: "k6", nama: "Hiburan dan jajan" },
  { id: "k7", nama: "Sosial dan zakat" },
  { id: "k8", nama: "Lain-lain dan tak terduga" },
  { id: "k9", nama: "Kesehatan" },
];

describe("tambahHari", () => {
  it("mundur dalam bulan yang sama", () => {
    expect(tambahHari("2026-12-19", -3)).toBe("2026-12-16");
  });
  it("melewati batas bulan dan tahun", () => {
    expect(tambahHari("2027-01-02", -6)).toBe("2026-12-27");
    expect(tambahHari("2026-03-01", -1)).toBe("2026-02-28");
  });
  it("mengenal tahun kabisat", () => {
    expect(tambahHari("2028-03-01", -1)).toBe("2028-02-29");
  });
  it("nol hari = tanggal yang sama", () => {
    expect(tambahHari(HARI_INI, 0)).toBe(HARI_INI);
  });
});

describe("buatEmailSimulasi", () => {
  const emails = buatEmailSimulasi(HARI_INI);

  it("ada tepat enam email dengan id berbeda", () => {
    expect(emails).toHaveLength(6);
    expect(new Set(emails.map((e) => e.id)).size).toBe(6);
  });

  it("semua alamat memakai domain example.com", () => {
    for (const e of emails) {
      expect(e.alamat).toMatch(/^[a-z0-9.]+@[a-z0-9.]+\.example\.com$/);
    }
  });

  it("tanggal relatif terhadap hari ini: tidak pernah di masa depan, yang terbaru dulu", () => {
    expect(emails[0].tanggal).toBe(HARI_INI);
    for (const e of emails) {
      expect(tanggalNyata(e.tanggal)).toBe(true);
      expect(e.tanggal <= HARI_INI).toBe(true);
    }
    const tanggal = emails.map((e) => e.tanggal);
    expect([...tanggal].sort().reverse()).toEqual(tanggal);
  });

  it("ikut bergeser bila hari ini berganti (lintas bulan)", () => {
    const awalTahun = buatEmailSimulasi("2027-01-02");
    expect(awalTahun[0].tanggal).toBe("2027-01-02");
    expect(awalTahun[5].tanggal).toBe("2026-12-27");
  });

  it("isian setiap email lolos pemeriksaan yang sama dengan formulir catat", () => {
    for (const e of emails) {
      expect(periksaJumlah(String(e.jumlah))).toEqual({ nilai: e.jumlah });
      expect(periksaCatatan(e.catatan)).toEqual({ nilai: e.catatan });
      expect(catatanValid(e.catatan)).toBe(true);
      expect(periksaTanggal(e.tanggal, HARI_INI)).toEqual({ nilai: e.tanggal });
    }
  });

  it("jumlah di catatan email sama dengan jumlah yang tertulis di isinya", () => {
    for (const e of emails) {
      const rupiah = e.jumlah.toLocaleString("id-ID");
      expect(e.isi.join("\n")).toContain(`Rp${rupiah}`);
    }
  });

  it("bekerja dengan hariIniWib() sungguhan", () => {
    const hasil = buatEmailSimulasi(hariIniWib());
    expect(hasil[0].tanggal).toBe(hariIniWib());
  });
});

describe("tebakKantong (hanya saran)", () => {
  const emails = buatEmailSimulasi(HARI_INI);
  const per = (id: string) => emails.find((e) => e.id === id)!;

  it("menebak kantong dari kata kunci pada nama kantong", () => {
    expect(tebakKantong(per("sim-kopi"), KANTONG)).toBe("k2");
    expect(tebakKantong(per("sim-ojek"), KANTONG)).toBe("k3");
    expect(tebakKantong(per("sim-listrik"), KANTONG)).toBe("k5");
    expect(tebakKantong(per("sim-belanja"), KANTONG)).toBe("k2");
    expect(tebakKantong(per("sim-streaming"), KANTONG)).toBe("k6");
    expect(tebakKantong(per("sim-apotek"), KANTONG)).toBe("k9");
  });

  it("tidak peduli huruf besar/kecil pada nama kantong", () => {
    expect(
      tebakKantong(per("sim-ojek"), [{ id: "x", nama: "TRANSPORTASI Harian" }]),
    ).toBe("x");
  });

  it("kata kunci yang lebih diutamakan menang", () => {
    // "makan" didahulukan dari "jajan": kopi masuk Makan, bukan Hiburan.
    const urutBalik = [...KANTONG].reverse();
    expect(tebakKantong(per("sim-kopi"), urutBalik)).toBe("k2");
  });

  it("tidak ada yang cocok -> null (pengguna memilih sendiri)", () => {
    expect(tebakKantong(per("sim-apotek"), [{ id: "z", nama: "Tabungan" }])).toBeNull();
    expect(tebakKantong(per("sim-kopi"), [])).toBeNull();
  });
});

describe("sudahDitarik", () => {
  const email = buatEmailSimulasi(HARI_INI)[0];
  const cocok = {
    tanggal: email.tanggal,
    jumlah: email.jumlah,
    catatan: email.catatan,
  };

  it("ada transaksi yang cocok -> sudah ditarik", () => {
    expect(sudahDitarik(email, [cocok])).toBe(true);
  });

  it("daftar kosong -> belum", () => {
    expect(sudahDitarik(email, [])).toBe(false);
  });

  it("beda tanggal, jumlah, atau catatan -> belum", () => {
    expect(sudahDitarik(email, [{ ...cocok, tanggal: "2026-12-18" }])).toBe(false);
    expect(sudahDitarik(email, [{ ...cocok, jumlah: cocok.jumlah + 1 }])).toBe(false);
    expect(sudahDitarik(email, [{ ...cocok, catatan: "Lain" }])).toBe(false);
    expect(sudahDitarik(email, [{ ...cocok, catatan: null }])).toBe(false);
  });

  it("mencari di antara banyak transaksi lain", () => {
    const lain = { tanggal: HARI_INI, jumlah: 1000, catatan: null };
    expect(sudahDitarik(email, [lain, lain, cocok])).toBe(true);
  });
});

describe("nilaiAwalDariEmail", () => {
  const email = buatEmailSimulasi(HARI_INI)[1];

  it("mengisi formulir dari email", () => {
    expect(nilaiAwalDariEmail(email, "k3")).toEqual({
      kantong_id: "k3",
      jumlah: "27000",
      catatan: "Ojek Lintas Antar",
      tanggal: "2026-12-18",
    });
  });

  it("tanpa tebakan kantong, pilihan dibiarkan kosong", () => {
    expect(nilaiAwalDariEmail(email, null).kantong_id).toBe("");
  });
});
