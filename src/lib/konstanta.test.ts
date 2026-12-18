import { describe, expect, it } from "vitest";
import { catatanValid, namaValid } from "@/lib/konstanta";

describe("catatanValid", () => {
  it("menerima catatan biasa, kosong, dan emoji", () => {
    expect(catatanValid("Makan siang di warung")).toBe(true);
    expect(catatanValid("")).toBe(true);
    expect(catatanValid("Kopi ☕ bersama")).toBe(true);
  });

  it("menerima tepat 100 karakter dan menolak 101", () => {
    expect(catatanValid("x".repeat(100))).toBe(true);
    expect(catatanValid("x".repeat(101))).toBe(false);
    // emoji dihitung 1 karakter, seperti di database
    expect(catatanValid("😀".repeat(100))).toBe(true);
    expect(catatanValid("😀".repeat(101))).toBe(false);
  });

  it.each([
    ["baris baru", "a\nb"],
    ["tab", "a\tb"],
    ["spasi lebar-nol U+200B", "a\u200Bb"],
    ["penanda arah RLO U+202E", "a\u202Eb"],
    ["byte-order-mark U+FEFF", "a\uFEFFb"],
    // lima karakter tambahan (R1)
    ["pemisah baris U+2028", "a\u2028b"],
    ["pemisah paragraf U+2029", "a\u2029b"],
    ["penanda arah Arab U+061C", "a\u061Cb"],
    ["tanda hubung lunak U+00AD", "a\u00ADb"],
    ["huruf pengisi Hangul U+3164", "a\u3164b"],
  ])("menolak catatan berisi %s", (_nama, teks) => {
    expect(catatanValid(teks)).toBe(false);
  });
});

describe("namaValid", () => {
  it("aturan nama sengaja TIDAK berubah (constraint nama ada di migrasi 4)", () => {
    expect(namaValid("Makan")).toBe(true);
    expect(namaValid("")).toBe(false);
    expect(namaValid("a\u200Bb")).toBe(false);
    // lima karakter tambahan belum dilarang di nama; sama dengan database
    expect(namaValid("a\u2028b")).toBe(true);
  });
});
