// Menguji muatKonteks: satu query saja, dan hasilnya disusun dengan benar.
// Supabase ditiru (tidak ada jaringan). Penjagaan RLS sungguhan diuji di
// supabase/tests/uji_privasi.sql, bukan di sini.

import { beforeEach, describe, expect, it, vi } from "vitest";

const A = "aaaaaaaa-0000-4000-8000-000000000000";
const B = "bbbbbbbb-0000-4000-8000-000000000000";

const tiru = vi.hoisted(() => ({
  user: { id: "u1" } as { id: string } | null,
  hasil: { data: null as unknown, error: null as unknown },
  query: [] as unknown[][],
}));

vi.mock("next/navigation", () => ({
  redirect: (tujuan: string) => {
    throw new Error(`redirect:${tujuan}`);
  },
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      getClaims: async () => ({
        data: tiru.user ? { claims: { sub: tiru.user.id } } : null,
      }),
    },
    from: (tabel: string) => ({
      select: (kolom: string) => ({
        eq: (nama: string, nilai: unknown) => ({
          order: async () => {
            tiru.query.push([tabel, kolom, nama, nilai]);
            return tiru.hasil;
          },
        }),
      }),
    }),
  }),
}));

import { muatKonteks } from "@/lib/rumah-tangga";

beforeEach(() => {
  tiru.user = { id: "u1" };
  tiru.hasil = {
    data: [{ peran: "pembuat", rumah_tangga: { id: A, nama: "Keluarga A" } }],
    error: null,
  };
  tiru.query = [];
});

describe("muatKonteks", () => {
  it("memakai satu query yang disaring ke pengguna yang login", async () => {
    const { daftar, aktif, galat } = await muatKonteks(undefined);
    expect(tiru.query).toEqual([
      ["anggota_rumah_tangga", "peran, rumah_tangga(id, nama)", "user_id", "u1"],
    ]);
    expect(daftar).toEqual([{ id: A, nama: "Keluarga A", peran: "pembuat" }]);
    expect(aktif).toEqual(daftar[0]);
    expect(galat).toBeUndefined();
  });

  it("belum login: diarahkan ke /masuk dan tidak ada query", async () => {
    tiru.user = null;
    await expect(muatKonteks(undefined)).rejects.toThrow("redirect:/masuk");
    expect(tiru.query).toEqual([]);
  });

  it("?rt= milik orang lain diabaikan", async () => {
    expect((await muatKonteks(B)).aktif?.id).toBe(A);
  });

  it("rumah tangga yang disembunyikan RLS (null) tidak ikut", async () => {
    tiru.hasil.data = [{ peran: "anggota", rumah_tangga: null }];
    const { daftar, aktif } = await muatKonteks(undefined);
    expect(daftar).toEqual([]);
    expect(aktif).toBeNull();
  });

  it.each(["PGRST200", "PGRST205"])(
    "tabel belum dibuat (%s): pesan yang ramah",
    async (code) => {
      tiru.hasil = { data: null, error: { code, message: "x" } };
      const { aktif, galat } = await muatKonteks(undefined);
      expect(aktif).toBeNull();
      expect(galat).toContain("Database belum siap");
    },
  );
});
