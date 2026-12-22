// Menguji pemeriksaan login dengan pustaka Supabase ASLI dan tanda tangan token
// sungguhan. Hanya jaringannya yang ditiru, supaya bisa dihitung berapa kali
// server Supabase ditanya.

import {
  createHmac,
  generateKeyPairSync,
  sign,
  type KeyObject,
} from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";

const ID = "00000001-0000-4000-8000-000000000000";
const tiru = vi.hoisted(() => ({ klien: null as unknown }));

vi.mock("next/navigation", () => ({
  redirect: (tujuan: string) => {
    throw new Error(`redirect:${tujuan}`);
  },
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => tiru.klien,
}));

import { muatKonteks, wajibLogin } from "@/lib/rumah-tangga";

const asli = generateKeyPairSync("ec", { namedCurve: "P-256" });
const palsu = generateKeyPairSync("ec", { namedCurve: "P-256" });
const b64 = (isi: unknown) =>
  Buffer.from(JSON.stringify(isi)).toString("base64url");
const detik = () => Math.floor(Date.now() / 1000);

function token(kunci: KeyObject | "HS256", exp = detik() + 3600): string {
  const hs = kunci === "HS256";
  const kepala = b64({
    alg: hs ? "HS256" : "ES256",
    typ: "JWT",
    kid: hs ? undefined : "k1",
  });
  const isi = `${kepala}.${b64({ sub: ID, role: "authenticated", exp })}`;
  const tanda = hs
    ? createHmac("sha256", "rahasia-uji").update(isi).digest("base64url")
    : sign("sha256", Buffer.from(isi), {
        key: kunci,
        dsaEncoding: "ieee-p1363",
      }).toString("base64url");
  return `${isi}.${tanda}`;
}

let tanyaUser = 0;
let sesiSah = true;

function pasangKlien(accessToken: string | null) {
  const sesi = accessToken && {
    access_token: accessToken,
    refresh_token: "r",
    token_type: "bearer",
    expires_in: 3600,
    expires_at: detik() + 3600,
    user: { id: ID },
  };
  const json = (isi: unknown, status = 200) =>
    new Response(JSON.stringify(isi), {
      status,
      headers: { "content-type": "application/json" },
    });
  tiru.klien = createClient("http://uji.invalid", "anon", {
    auth: {
      autoRefreshToken: false,
      storage: {
        getItem: () => (sesi ? JSON.stringify(sesi) : null),
        setItem: () => {},
        removeItem: () => {},
      },
    },
    global: {
      fetch: async (alamat) => {
        const url = String(alamat);
        if (url.includes("jwks.json")) {
          const jwk = asli.publicKey.export({ format: "jwk" });
          return json({
            keys: [{ ...jwk, kid: "k1", alg: "ES256", key_ops: ["verify"] }],
          });
        }
        if (url.includes("/auth/v1/user")) {
          tanyaUser++;
          return sesiSah ? json({ id: ID }) : json({ message: "dicabut" }, 403);
        }
        return json([]);
      },
    },
  });
}

beforeEach(() => {
  tanyaUser = 0;
  sesiSah = true;
});

describe("login di halaman (muatKonteks)", () => {
  it("kunci asimetris: sah tanpa bertanya ke Supabase", async () => {
    pasangKlien(token(asli.privateKey));
    expect((await muatKonteks(undefined)).user).toEqual({ id: ID });
    expect(tanyaUser).toBe(0);
  });

  it("kunci lama HS256: tetap bertanya ke Supabase", async () => {
    pasangKlien(token("HS256"));
    expect((await muatKonteks(undefined)).user.id).toBe(ID);
    expect(tanyaUser).toBe(1);
  });

  it("HS256 yang ditolak Supabase: ke /masuk", async () => {
    sesiSah = false;
    pasangKlien(token("HS256"));
    await expect(muatKonteks(undefined)).rejects.toThrow("redirect:/masuk");
  });

  it("tanda tangan palsu: ke /masuk", async () => {
    pasangKlien(token(palsu.privateKey));
    await expect(muatKonteks(undefined)).rejects.toThrow("redirect:/masuk");
  });

  it("token kedaluwarsa: ke /masuk", async () => {
    pasangKlien(token(asli.privateKey, detik() - 10));
    await expect(muatKonteks(undefined)).rejects.toThrow("redirect:/masuk");
  });

  it("tidak ada sesi: ke /masuk", async () => {
    pasangKlien(null);
    await expect(muatKonteks(undefined)).rejects.toThrow("redirect:/masuk");
  });
});

describe("login di Server Action (wajibLogin)", () => {
  it("selalu bertanya ke Supabase, dan menolak sesi yang dicabut", async () => {
    pasangKlien(token(asli.privateKey));
    expect((await wajibLogin()).user.id).toBe(ID);
    expect(tanyaUser).toBe(1);

    sesiSah = false;
    await expect(wajibLogin()).rejects.toThrow("redirect:/masuk");
  });
});
