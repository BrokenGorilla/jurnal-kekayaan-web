// Menguji aksi kotak masuk dengan Supabase tiruan (tanpa jaringan): urutan
// pemeriksaan, apa yang dikirim ke database, dan pesan galatnya.

import { beforeEach, describe, expect, it, vi } from "vitest";

const RT = "22222222-2222-4222-8222-222222222222";
const MASUK = "44444444-4444-4444-8444-444444444444";
const K1 = "11111111-1111-4111-8111-111111111111";
const K2 = "33333333-3333-4333-8333-333333333333";

type Galat = { message: string; code?: string } | null;

const tiruan = vi.hoisted(() => ({
  rpc: [] as { nama: string; args: Record<string, unknown> }[],
  rpcGalat: {} as Record<string, Galat>, // kunci: id baris
  sisip: [] as { tabel: string; nilai: Record<string, unknown> }[],
  sisipGalat: null as Galat,
  aturan: [] as { kata_kunci: string; kantong_id: string }[],
  masuk: [] as { id: string; catatan: string | null }[],
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/rumah-tangga", () => ({
  wajibLogin: async () => ({
    user: { id: "u" },
    supabase: {
      rpc: async (nama: string, args: Record<string, unknown>) => {
        tiruan.rpc.push({ nama, args });
        const galat = tiruan.rpcGalat[String(args.p_id)] ?? null;
        return { data: galat ? null : "ok", error: galat };
      },
      from: (tabel: string) => ({
        insert: async (nilai: Record<string, unknown>) => {
          tiruan.sisip.push({ tabel, nilai });
          return { error: tiruan.sisipGalat };
        },
        select: () => {
          const rantai = {
            eq: () => rantai,
            order: () => rantai,
            then: (selesai: (h: unknown) => unknown) =>
              selesai({
                data: tabel === "aturan_kata_kunci" ? tiruan.aturan : tiruan.masuk,
                error: null,
              }),
          };
          return rantai;
        },
      }),
    },
  }),
}));

import { imporBaris, kategorikanBaris, terapkanAturan } from "./actions";

function form(isi: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(isi)) f.set(k, v);
  return f;
}

beforeEach(() => {
  tiruan.rpc = [];
  tiruan.rpcGalat = {};
  tiruan.sisip = [];
  tiruan.sisipGalat = null;
  tiruan.aturan = [];
  tiruan.masuk = [];
});

describe("kategorikanBaris", () => {
  it("tanpa kata kunci: hanya memanggil kategorikan_masuk", async () => {
    const hasil = await kategorikanBaris({}, form({ rt: RT, masuk_id: MASUK, kantong_id: K1 }));
    expect(hasil.galat).toBeUndefined();
    expect(tiruan.rpc).toEqual([{ nama: "kategorikan_masuk", args: { p_id: MASUK, p_kantong_id: K1 } }]);
    expect(tiruan.sisip).toHaveLength(0);
  });

  it("kata kunci tidak sah: ditolak SEBELUM transaksi dipindah", async () => {
    const hasil = await kategorikanBaris(
      {},
      form({ rt: RT, masuk_id: MASUK, kantong_id: K1, kata_kunci: "<b>" }),
    );
    expect(hasil.galat).toBeTruthy();
    expect(tiruan.rpc).toHaveLength(0);
  });

  it("kata kunci sah: aturan disimpan huruf kecil", async () => {
    const hasil = await kategorikanBaris(
      {},
      form({ rt: RT, masuk_id: MASUK, kantong_id: K1, kata_kunci: "  Warung  Bu Sari " }),
    );
    expect(hasil.sukses).toContain("warung bu sari");
    expect(tiruan.sisip).toEqual([
      { tabel: "aturan_kata_kunci", nilai: { rumah_tangga_id: RT, kata_kunci: "warung bu sari", kantong_id: K1 } },
    ]);
  });

  it("kata kunci sudah ada: transaksi tetap terpindah, pesan menjelaskan", async () => {
    tiruan.sisipGalat = { message: 'duplicate key value violates unique constraint "aturan_kata_kunci_unik"', code: "23505" };
    const hasil = await kategorikanBaris(
      {},
      form({ rt: RT, masuk_id: MASUK, kantong_id: K1, kata_kunci: "kopi" }),
    );
    expect(hasil.galat).toBeUndefined();
    expect(hasil.sukses).toContain("dimasukkan ke kantong");
    expect(hasil.sukses).toContain("tidak tersimpan");
  });

  it("baris sudah tidak ada: galat ramah, aturan tidak dibuat", async () => {
    tiruan.rpcGalat[MASUK] = { message: "tidak_ditemukan" };
    const hasil = await kategorikanBaris(
      {},
      form({ rt: RT, masuk_id: MASUK, kantong_id: K1, kata_kunci: "kopi" }),
    );
    expect(hasil.galat).toContain("sudah tidak ada");
    expect(tiruan.sisip).toHaveLength(0);
  });

  it("id bukan UUID atau kantong kosong ditolak tanpa menyentuh database", async () => {
    expect((await kategorikanBaris({}, form({ rt: "x", masuk_id: MASUK, kantong_id: K1 }))).galat).toBeTruthy();
    expect((await kategorikanBaris({}, form({ rt: RT, masuk_id: "x", kantong_id: K1 }))).galat).toBeTruthy();
    expect((await kategorikanBaris({}, form({ rt: RT, masuk_id: MASUK, kantong_id: "" }))).galat).toBeTruthy();
    expect(tiruan.rpc).toHaveLength(0);
  });
});

describe("terapkanAturan", () => {
  const ID2 = "55555555-5555-4555-8555-555555555555";
  const ID3 = "66666666-6666-4666-8666-666666666666";

  it("tanpa aturan: galat, tanpa pemindahan", async () => {
    const hasil = await terapkanAturan({}, form({ rt: RT }));
    expect(hasil.galat).toContain("Belum ada aturan");
    expect(tiruan.rpc).toHaveLength(0);
  });

  it("memindahkan hanya yang cocok, kata kunci terpanjang menang", async () => {
    tiruan.aturan = [
      { kata_kunci: "kopi", kantong_id: K1 },
      { kata_kunci: "kopi senandika", kantong_id: K2 },
    ];
    tiruan.masuk = [
      { id: MASUK, catatan: "Kedai Kopi Senandika" },
      { id: ID2, catatan: "Warung Bu Sari" },
      { id: ID3, catatan: "Kopi susu" },
    ];
    const hasil = await terapkanAturan({}, form({ rt: RT }));
    expect(hasil.sukses).toContain("2 transaksi");
    expect(tiruan.rpc.map((r) => r.args)).toEqual([
      { p_id: MASUK, p_kantong_id: K2 },
      { p_id: ID3, p_kantong_id: K1 },
    ]);
  });

  it("baris yang sudah dipindah anggota lain dilewati", async () => {
    tiruan.aturan = [{ kata_kunci: "kopi", kantong_id: K1 }];
    tiruan.masuk = [
      { id: MASUK, catatan: "kopi a" },
      { id: ID2, catatan: "kopi b" },
    ];
    tiruan.rpcGalat[MASUK] = { message: "tidak_ditemukan" };
    const hasil = await terapkanAturan({}, form({ rt: RT }));
    expect(hasil.sukses).toContain("1 transaksi");
  });

  it("galat lain menghentikan proses dan melaporkan yang sudah terpindah", async () => {
    tiruan.aturan = [{ kata_kunci: "kopi", kantong_id: K1 }];
    tiruan.masuk = [
      { id: MASUK, catatan: "kopi a" },
      { id: ID2, catatan: "kopi b" },
    ];
    tiruan.rpcGalat[ID2] = { message: "batas_transaksi" };
    const hasil = await terapkanAturan({}, form({ rt: RT }));
    expect(hasil.galat).toContain("1 transaksi sudah dipindahkan");
    expect(tiruan.rpc).toHaveLength(2);
  });

  it("tidak ada yang cocok: sukses tanpa pemindahan", async () => {
    tiruan.aturan = [{ kata_kunci: "kopi", kantong_id: K1 }];
    tiruan.masuk = [{ id: MASUK, catatan: "warung" }];
    const hasil = await terapkanAturan({}, form({ rt: RT }));
    expect(hasil.sukses).toContain("Tidak ada");
    expect(tiruan.rpc).toHaveLength(0);
  });
});

describe("imporBaris", () => {
  const b = {
    kunci: "gs-abcdefgh",
    tanggal: "2026-12-20",
    jumlah: 5000,
    catatan: null,
    sumber: null,
    kantong_id: null,
  };

  it("meneruskan hanya kolom yang dikenal ke impor_transaksi", async () => {
    const hasil = await imporBaris(RT, [{ ...b, pribadi: true } as never]);
    expect("galat" in hasil).toBe(false);
    expect(tiruan.rpc).toEqual([
      { nama: "impor_transaksi", args: { p_rumah_tangga_id: RT, p_baris: [b] } },
    ]);
  });

  it("menolak rt salah, daftar kosong, lebih dari 200, dan bukan objek", async () => {
    for (const hasil of [
      await imporBaris("x", [b]),
      await imporBaris(RT, []),
      await imporBaris(RT, Array.from({ length: 201 }, () => b)),
      await imporBaris(RT, [null as never]),
    ]) {
      expect("galat" in hasil).toBe(true);
    }
    expect(tiruan.rpc).toHaveLength(0);
  });
});
