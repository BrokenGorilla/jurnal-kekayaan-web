// Menguji bahwa ubahTransaksi hanya mengirim kolom yang diubah ke database,
// dan bahwa tambahTransaksi mengirim penanda pribadi (tanpa dicatat_oleh).
// Supabase dan login ditiru (tidak ada jaringan); yang diperiksa adalah isi
// perintah UPDATE yang dibuat Server Action.

import { beforeEach, describe, expect, it, vi } from "vitest";

const RT = "22222222-2222-4222-8222-222222222222";
const ID = "44444444-4444-4444-8444-444444444444";
const KANTONG_B = "33333336-3333-4333-8333-333333333333";

const tangkap = vi.hoisted(() => ({
  payload: null as Record<string, unknown> | null,
  filter: [] as [string, unknown][],
  baris: 1,
  sentuh: 0,
  sisip: null as Record<string, unknown> | null,
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/rumah-tangga", () => ({
  wajibLogin: async () => ({
    user: { id: "u" },
    supabase: {
      from: () => ({
        insert: async (payload: Record<string, unknown>) => {
          tangkap.sisip = payload;
          tangkap.sentuh++;
          return { error: null };
        },
        update(payload: Record<string, unknown>) {
          tangkap.payload = payload;
          tangkap.sentuh++;
          const rantai = {
            eq(kolom: string, nilai: unknown) {
              tangkap.filter.push([kolom, nilai]);
              return rantai;
            },
            select: async () => ({
              data: Array.from({ length: tangkap.baris }, () => ({ id: ID })),
              error: null,
            }),
          };
          return rantai;
        },
      }),
    },
  }),
}));

import { tambahTransaksi, ubahTransaksi } from "@/app/transaksi/actions";
import { kolomYangBerubah } from "@/lib/transaksi";

function isian(kolom: Record<string, string>): FormData {
  const fd = new FormData();
  fd.set("rt", RT);
  fd.set("transaksi_id", ID);
  for (const [k, v] of Object.entries(kolom)) fd.set(k, v);
  return fd;
}

beforeEach(() => {
  tangkap.payload = null;
  tangkap.filter = [];
  tangkap.baris = 1;
  tangkap.sentuh = 0;
  tangkap.sisip = null;
});

describe("ubahTransaksi mengirim hanya kolom yang dikirim", () => {
  it("hanya kantong -> UPDATE hanya kantong_id", async () => {
    const hasil = await ubahTransaksi({}, isian({ kantong_id: KANTONG_B }));
    expect(hasil.sukses).toBeDefined();
    expect(tangkap.payload).toEqual({ kantong_id: KANTONG_B });
  });
  it("hanya tanggal -> UPDATE hanya tanggal", async () => {
    await ubahTransaksi({}, isian({ tanggal: "2026-11-18" }));
    expect(tangkap.payload).toEqual({ tanggal: "2026-11-18" });
  });
  it("hanya jumlah -> UPDATE hanya jumlah (angka)", async () => {
    await ubahTransaksi({}, isian({ jumlah: "35000" }));
    expect(tangkap.payload).toEqual({ jumlah: 35000 });
  });
  it("hanya catatan -> UPDATE hanya catatan; kosong menjadi null", async () => {
    await ubahTransaksi({}, isian({ catatan: "Makan malam" }));
    expect(tangkap.payload).toEqual({ catatan: "Makan malam" });
    await ubahTransaksi({}, isian({ catatan: "" }));
    expect(tangkap.payload).toEqual({ catatan: null });
  });
  it("dua kolom -> dua kolom itu saja", async () => {
    await ubahTransaksi({}, isian({ kantong_id: KANTONG_B, tanggal: "2026-11-18" }));
    expect(tangkap.payload).toEqual({ kantong_id: KANTONG_B, tanggal: "2026-11-18" });
  });
  it("tetap dibatasi id dan rumah tangga di sisi server", async () => {
    await ubahTransaksi({}, isian({ tanggal: "2026-11-18" }));
    expect(tangkap.filter).toEqual([
      ["id", ID],
      ["rumah_tangga_id", RT],
    ]);
  });
  it("tidak ada kolom yang dikirim -> ditolak dan database TIDAK disentuh", async () => {
    const hasil = await ubahTransaksi({}, isian({}));
    expect(hasil).toEqual({ galat: "Tidak ada yang diubah." });
    expect(tangkap.sentuh).toBe(0);
  });
  it("isian tak sah -> ditolak dan database TIDAK disentuh", async () => {
    const hasil = await ubahTransaksi({}, isian({ tanggal: "2999-01-01" }));
    expect(hasil.galat).toBe("Tanggal tidak boleh di masa depan (menurut waktu Jakarta).");
    expect(tangkap.sentuh).toBe(0);
  });
  it("kolom yang tak dikirim tidak ikut diperiksa (kantong saja, tanpa jumlah)", async () => {
    const hasil = await ubahTransaksi({}, isian({ kantong_id: KANTONG_B }));
    expect(hasil.galat).toBeUndefined();
  });
  it("rumah tangga atau id bukan uuid -> ditolak sebelum menyentuh database", async () => {
    const fd = isian({ tanggal: "2026-11-18" });
    fd.set("rt", "ngawur");
    expect(await ubahTransaksi({}, fd)).toEqual({
      galat: "Rumah tangga tidak dikenali. Muat ulang halaman.",
    });
    expect(tangkap.sentuh).toBe(0);
  });
  it("nol baris terubah (bukan milik rumah tangga / sudah dihapus) -> pesan tidak ditemukan", async () => {
    tangkap.baris = 0;
    const hasil = await ubahTransaksi({}, isian({ tanggal: "2026-11-18" }));
    expect(hasil).toEqual({ galat: "Transaksi tidak ditemukan. Mungkin sudah dihapus." });
  });
});

describe("alur lembar: dari pilihan pengguna sampai UPDATE", () => {
  // Nilai saat lembar dibuka; selama lembar terbuka orang lain mengubah jumlah
  // di database (tidak terlihat di sini). Lembar hanya mengirim yang diubah.
  const asal = {
    kantong_id: "33333332-3333-4333-8333-333333333333",
    jumlah: 32000,
    catatan: "Makan siang" as string | null,
    tanggal: "2026-12-18",
    pribadi: false,
  };
  const sama = {
    kantong_id: asal.kantong_id,
    jumlah: "32000",
    catatan: "Makan siang",
    tanggal: asal.tanggal,
  };
  async function kirimDariLembar(pilihan: Partial<typeof sama>) {
    const fd = new FormData();
    fd.set("rt", RT);
    fd.set("transaksi_id", ID);
    for (const [k, v] of Object.entries(kolomYangBerubah(asal, { ...sama, ...pilihan }))) {
      fd.set(k, v);
    }
    return ubahTransaksi({}, fd);
  }
  it("pindah kantong: jumlah, catatan, dan tanggal tidak dikirim ulang", async () => {
    await kirimDariLembar({ kantong_id: KANTONG_B });
    expect(tangkap.payload).toEqual({ kantong_id: KANTONG_B });
  });
  it("ubah tanggal: kantong, jumlah, dan catatan tidak dikirim ulang", async () => {
    await kirimDariLembar({ tanggal: "2026-11-18" });
    expect(tangkap.payload).toEqual({ tanggal: "2026-11-18" });
  });
  it("ubah jumlah: kantong, catatan, dan tanggal tidak dikirim ulang", async () => {
    await kirimDariLembar({ jumlah: "40000" });
    expect(tangkap.payload).toEqual({ jumlah: 40000 });
  });
  it("tidak ada perubahan: tidak ada yang dikirim sama sekali", async () => {
    await kirimDariLembar({});
    expect(tangkap.sentuh).toBe(0);
  });
});

describe("transaksi pribadi di Server Action", () => {
  const KANTONG_A = "33333332-3333-4333-8333-333333333333";
  function formTambah(ekstra: Record<string, string> = {}): FormData {
    const fd = new FormData();
    fd.set("rt", RT);
    fd.set("kantong_id", KANTONG_A);
    fd.set("jumlah", "25000");
    fd.set("catatan", "Makan siang");
    fd.set("tanggal", "2026-01-05");
    for (const [k, v] of Object.entries(ekstra)) fd.set(k, v);
    return fd;
  }
  it("tambah tanpa centang -> pribadi false (bersama)", async () => {
    const hasil = await tambahTransaksi({}, formTambah());
    expect(hasil.sukses).toBe("Transaksi Rp25.000 dicatat.");
    expect(tangkap.sisip).toMatchObject({ pribadi: false, jumlah: 25000 });
  });
  it("tambah dengan kotak 'on' -> pribadi true, pesan menyebut pribadi", async () => {
    const hasil = await tambahTransaksi({}, formTambah({ pribadi: "on" }));
    expect(hasil.sukses).toBe("Transaksi pribadi Rp25.000 dicatat.");
    expect(tangkap.sisip).toMatchObject({ pribadi: true });
  });
  it("nilai selain 'on' (mis. 'true' dari klien nakal) dianggap bukan centang", async () => {
    await tambahTransaksi({}, formTambah({ pribadi: "true" }));
    expect(tangkap.sisip).toMatchObject({ pribadi: false });
  });
  it("dicatat_oleh TIDAK pernah dikirim, walau dititipkan di formulir", async () => {
    await tambahTransaksi({}, formTambah({ pribadi: "on", dicatat_oleh: "bukan-saya" }));
    expect(tangkap.sisip).not.toHaveProperty("dicatat_oleh");
  });
  it("ubah: pribadi 'true' sendirian -> UPDATE hanya pribadi", async () => {
    await ubahTransaksi({}, isian({ pribadi: "true" }));
    expect(tangkap.payload).toEqual({ pribadi: true });
    await ubahTransaksi({}, isian({ pribadi: "false" }));
    expect(tangkap.payload).toEqual({ pribadi: false });
  });
  it("ubah: pribadi tak dikenal ditolak dan database TIDAK disentuh", async () => {
    const hasil = await ubahTransaksi({}, isian({ pribadi: "ya" }));
    expect(hasil.galat).toBe("Pilihan pribadi tidak dikenali. Muat ulang halaman.");
    expect(tangkap.sentuh).toBe(0);
  });
  it("ubah tanpa menyebut pribadi tidak menyentuh kolom pribadi", async () => {
    await ubahTransaksi({}, isian({ jumlah: "35000" }));
    expect(tangkap.payload).not.toHaveProperty("pribadi");
  });
});
