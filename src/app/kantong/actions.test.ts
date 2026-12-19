// Menguji bahwa ubahKantongSebagian hanya mengirim kolom yang dikirim ke
// database. Supabase dan login ditiru (tidak ada jaringan); yang diperiksa
// adalah isi perintah UPDATE/DELETE yang dibuat Server Action. Penjagaan RLS
// sungguhan diuji di supabase/tests/uji_privasi.sql, bukan di sini.

import { beforeEach, describe, expect, it, vi } from "vitest";

const RT = "22222222-2222-4222-8222-222222222222";
const ID = "44444444-4444-4444-8444-444444444444";

const tangkap = vi.hoisted(() => ({
  payload: null as Record<string, unknown> | null,
  filter: [] as [string, unknown][],
  baris: 1,
  sentuh: 0,
  hapus: 0,
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/rumah-tangga", () => ({
  wajibLogin: async () => ({
    user: { id: "u" },
    supabase: {
      from: () => ({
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
        delete() {
          tangkap.hapus++;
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

import { hapusKantong, ubahKantongSebagian } from "@/app/kantong/actions";

function isian(kolom: Record<string, string>): FormData {
  const fd = new FormData();
  fd.set("rt", RT);
  fd.set("kantong_id", ID);
  for (const [k, v] of Object.entries(kolom)) fd.set(k, v);
  return fd;
}

beforeEach(() => {
  tangkap.payload = null;
  tangkap.filter = [];
  tangkap.baris = 1;
  tangkap.sentuh = 0;
  tangkap.hapus = 0;
});

describe("ubahKantongSebagian mengirim hanya kolom yang dikirim", () => {
  it("hanya nama -> UPDATE hanya nama", async () => {
    const hasil = await ubahKantongSebagian({}, isian({ nama: "Makan siang" }));
    expect(hasil.sukses).toBeDefined();
    expect(tangkap.payload).toEqual({ nama: "Makan siang" });
  });
  it("hanya limit -> UPDATE hanya limit_bulanan (angka)", async () => {
    await ubahKantongSebagian({}, isian({ limit_bulanan: "1500000" }));
    expect(tangkap.payload).toEqual({ limit_bulanan: 1500000 });
  });
  it("hanya variabel -> UPDATE hanya variabel", async () => {
    await ubahKantongSebagian({}, isian({ variabel: "tidak" }));
    expect(tangkap.payload).toEqual({ variabel: false });
    await ubahKantongSebagian({}, isian({ variabel: "ya" }));
    expect(tangkap.payload).toEqual({ variabel: true });
  });
  it("dua kolom -> dua kolom itu saja", async () => {
    await ubahKantongSebagian({}, isian({ nama: "Baru", limit_bulanan: "900000" }));
    expect(tangkap.payload).toEqual({ nama: "Baru", limit_bulanan: 900000 });
  });
  it("tetap dibatasi id dan rumah tangga di sisi server", async () => {
    await ubahKantongSebagian({}, isian({ nama: "Baru" }));
    expect(tangkap.filter).toEqual([
      ["id", ID],
      ["rumah_tangga_id", RT],
    ]);
  });
  it("tanpa kolom -> 'Tidak ada yang diubah.' dan database tidak disentuh", async () => {
    const hasil = await ubahKantongSebagian({}, isian({}));
    expect(hasil.galat).toBe("Tidak ada yang diubah.");
    expect(tangkap.sentuh).toBe(0);
  });
  it("isian tidak valid -> galat dan database tidak disentuh", async () => {
    expect((await ubahKantongSebagian({}, isian({ nama: "  " }))).galat).toBeDefined();
    expect(
      (await ubahKantongSebagian({}, isian({ limit_bulanan: "abc" }))).galat,
    ).toBeDefined();
    expect(tangkap.sentuh).toBe(0);
  });
  it("id bukan UUID ditolak sebelum menyentuh database", async () => {
    const fd = isian({ nama: "Baru" });
    fd.set("kantong_id", "bukan-uuid");
    expect((await ubahKantongSebagian({}, fd)).galat).toBeDefined();
    expect(tangkap.sentuh).toBe(0);
  });
  it("nol baris terubah -> 'Kantong tidak ditemukan.'", async () => {
    tangkap.baris = 0;
    const hasil = await ubahKantongSebagian({}, isian({ nama: "Baru" }));
    expect(hasil.galat).toBe("Kantong tidak ditemukan. Mungkin sudah dihapus.");
  });
});

describe("hapusKantong (tidak berubah)", () => {
  it("menghapus dengan filter id dan rumah tangga", async () => {
    const hasil = await hapusKantong({}, isian({}));
    expect(hasil.sukses).toBe("Kantong dihapus.");
    expect(tangkap.hapus).toBe(1);
    expect(tangkap.filter).toEqual([
      ["id", ID],
      ["rumah_tangga_id", RT],
    ]);
  });
});
