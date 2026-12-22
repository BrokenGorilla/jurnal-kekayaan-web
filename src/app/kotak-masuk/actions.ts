"use server";

// Aksi untuk kotak masuk impor: kategorikan, koreksi, buang, terapkan aturan,
// isi contoh (simulasi); dan untuk aturan kata kunci serta sumber email.
// Penjagaan ada di DUA lapis, seperti kantong dan transaksi:
//   1. Di sini: memeriksa login dan bentuk isian (pesan galat yang ramah).
//   2. Di database (migrasi 14): RLS (hanya anggota rumah tangga itu), kunci
//      gabungan (kantong harus milik rumah tangga yang sama), aturan data,
//      batas jumlah, dan fungsi kategorikan_masuk / impor_transaksi.
// Pengguna tidak punya izin menulis langsung ke kotak masuk: baris hanya
// masuk lewat impor_transaksi().

import { revalidatePath } from "next/cache";
import {
  adalahUuid,
  ambilTeks,
  terjemahkanGalatDb,
  type HasilAksi,
} from "@/lib/aksi";
import {
  buatContohKotakMasuk,
  cocokkanKantong,
  periksaAlamatSumber,
  periksaKataKunci,
  periksaNamaSumber,
  MAKS_BARIS_IMPOR,
  type BarisImpor,
} from "@/lib/impor";
import { wajibLogin } from "@/lib/rumah-tangga";
import {
  periksaCatatan,
  periksaJumlah,
  periksaKantong,
  periksaTanggal,
} from "@/lib/transaksi";
import { hariIniWib } from "@/lib/waktu";

const PESAN_RT = "Rumah tangga tidak dikenali. Muat ulang halaman.";
const PESAN_BARIS = "Transaksi tidak dikenali. Muat ulang halaman.";

// Berapa baris paling banyak yang diproses satu kali "Terapkan aturan".
const MAKS_TERAPKAN = 100;

function segarkan() {
  revalidatePath("/", "layout");
}

// ---------------------------------------------------------------------
// Kategorikan satu baris (dan, bila diisi, ingat kata kuncinya)
// ---------------------------------------------------------------------
export async function kategorikanBaris(
  _state: HasilAksi,
  formData: FormData,
): Promise<HasilAksi> {
  const rt = ambilTeks(formData, "rt");
  const masukId = ambilTeks(formData, "masuk_id");
  const kantongTeks = ambilTeks(formData, "kantong_id");
  const kataTeks = ambilTeks(formData, "kata_kunci").trim();
  const nilai = { kantong_id: kantongTeks, kata_kunci: kataTeks };

  if (!adalahUuid(rt)) return { galat: PESAN_RT };
  if (!adalahUuid(masukId)) return { galat: PESAN_BARIS };
  const kantong = periksaKantong(kantongTeks);
  if ("galat" in kantong) return { galat: kantong.galat, nilai };

  // Kata kunci (opsional) diperiksa SEBELUM transaksinya dipindah, supaya
  // ketikan yang salah tidak membuat setengah pekerjaan selesai.
  let kata: string | null = null;
  if (kataTeks !== "") {
    const hasil = periksaKataKunci(kataTeks);
    if ("galat" in hasil) return { galat: hasil.galat, nilai };
    kata = hasil.nilai;
  }

  const { supabase } = await wajibLogin();
  const { error } = await supabase.rpc("kategorikan_masuk", {
    p_id: masukId,
    p_kantong_id: kantong.nilai,
  });
  if (error) return { galat: terjemahkanGalatDb(error), nilai };

  if (kata !== null) {
    const { error: galatAturan } = await supabase.from("aturan_kata_kunci").insert({
      rumah_tangga_id: rt,
      kata_kunci: kata,
      kantong_id: kantong.nilai,
    });
    if (galatAturan) {
      segarkan();
      return {
        sukses: `Transaksi dimasukkan ke kantong. Tetapi kata kunci "${kata}" tidak tersimpan: ${terjemahkanGalatDb(galatAturan)}`,
      };
    }
  }

  segarkan();
  return {
    sukses:
      kata !== null
        ? `Transaksi dimasukkan ke kantong, dan kata kunci "${kata}" diingat.`
        : "Transaksi dimasukkan ke kantong.",
  };
}

// ---------------------------------------------------------------------
// Koreksi jumlah, tanggal, dan catatan sebelum dikategorikan
// ---------------------------------------------------------------------
export async function koreksiBaris(
  _state: HasilAksi,
  formData: FormData,
): Promise<HasilAksi> {
  const rt = ambilTeks(formData, "rt");
  const masukId = ambilTeks(formData, "masuk_id");
  const jumlahTeks = ambilTeks(formData, "jumlah").trim();
  const tanggalTeks = ambilTeks(formData, "tanggal").trim();
  const catatanTeks = ambilTeks(formData, "catatan").trim();
  const nilai = { jumlah: jumlahTeks, tanggal: tanggalTeks, catatan: catatanTeks };

  if (!adalahUuid(rt)) return { galat: PESAN_RT };
  if (!adalahUuid(masukId)) return { galat: PESAN_BARIS };
  const jumlah = periksaJumlah(jumlahTeks);
  if ("galat" in jumlah) return { galat: jumlah.galat, nilai };
  const tanggal = periksaTanggal(tanggalTeks, hariIniWib());
  if ("galat" in tanggal) return { galat: tanggal.galat, nilai };
  const catatan = periksaCatatan(catatanTeks);
  if ("galat" in catatan) return { galat: catatan.galat, nilai };

  const { supabase } = await wajibLogin();
  const { data, error } = await supabase
    .from("transaksi_masuk")
    .update({
      jumlah: jumlah.nilai,
      tanggal: tanggal.nilai,
      catatan: catatan.nilai,
    })
    .eq("id", masukId)
    .eq("rumah_tangga_id", rt)
    .select("id");
  if (error) return { galat: terjemahkanGalatDb(error), nilai };
  if (!data || data.length === 0) {
    return { galat: terjemahkanGalatDb({ message: "tidak_ditemukan" }), nilai };
  }

  segarkan();
  return { sukses: "Koreksi disimpan." };
}

// ---------------------------------------------------------------------
// Buang satu baris dari kotak masuk (bukan transaksi sungguhan)
// ---------------------------------------------------------------------
export async function buangBaris(
  _state: HasilAksi,
  formData: FormData,
): Promise<HasilAksi> {
  const rt = ambilTeks(formData, "rt");
  const masukId = ambilTeks(formData, "masuk_id");
  if (!adalahUuid(rt)) return { galat: PESAN_RT };
  if (!adalahUuid(masukId)) return { galat: PESAN_BARIS };

  const { supabase } = await wajibLogin();
  const { data, error } = await supabase
    .from("transaksi_masuk")
    .delete()
    .eq("id", masukId)
    .eq("rumah_tangga_id", rt)
    .select("id");
  if (error) return { galat: terjemahkanGalatDb(error) };
  if (!data || data.length === 0) {
    return { galat: terjemahkanGalatDb({ message: "tidak_ditemukan" }) };
  }

  segarkan();
  return { sukses: "Dibuang dari kotak masuk." };
}

// ---------------------------------------------------------------------
// Terapkan semua aturan kata kunci ke kotak masuk
// ---------------------------------------------------------------------
export async function terapkanAturan(
  _state: HasilAksi,
  formData: FormData,
): Promise<HasilAksi> {
  const rt = ambilTeks(formData, "rt");
  if (!adalahUuid(rt)) return { galat: PESAN_RT };

  const { supabase } = await wajibLogin();
  const [aturanHasil, masukHasil] = await Promise.all([
    supabase
      .from("aturan_kata_kunci")
      .select("kata_kunci, kantong_id")
      .eq("rumah_tangga_id", rt)
      .order("dibuat_pada", { ascending: true }),
    supabase
      .from("transaksi_masuk")
      .select("id, catatan")
      .eq("rumah_tangga_id", rt)
      .order("tanggal", { ascending: false })
      .order("dibuat_pada", { ascending: false }),
  ]);
  if (aturanHasil.error) return { galat: terjemahkanGalatDb(aturanHasil.error) };
  if (masukHasil.error) return { galat: terjemahkanGalatDb(masukHasil.error) };

  const aturan = (aturanHasil.data ?? []) as {
    kata_kunci: string;
    kantong_id: string;
  }[];
  if (aturan.length === 0) {
    return { galat: "Belum ada aturan kata kunci. Tambahkan dulu di Aturan dan sumber." };
  }

  const cocok: { id: string; kantong: string }[] = [];
  for (const b of (masukHasil.data ?? []) as { id: string; catatan: string | null }[]) {
    const kantong = cocokkanKantong(b.catatan, aturan);
    if (kantong) cocok.push({ id: b.id, kantong });
  }
  if (cocok.length === 0) {
    return { sukses: "Tidak ada transaksi di kotak masuk yang cocok dengan aturan." };
  }

  let berhasil = 0;
  for (const c of cocok.slice(0, MAKS_TERAPKAN)) {
    const { error } = await supabase.rpc("kategorikan_masuk", {
      p_id: c.id,
      p_kantong_id: c.kantong,
    });
    if (error) {
      // Baris yang sudah dipindahkan anggota lain: lewati. Galat lain berhenti
      // (mis. batas 1.000 transaksi tercapai) dan dilaporkan.
      if (error.message === "tidak_ditemukan") continue;
      segarkan();
      return {
        galat: `${berhasil} transaksi sudah dipindahkan, lalu berhenti: ${terjemahkanGalatDb(error)}`,
      };
    }
    berhasil++;
  }

  segarkan();
  const sisa = cocok.length - Math.min(cocok.length, MAKS_TERAPKAN);
  return {
    sukses:
      sisa > 0
        ? `${berhasil} transaksi dimasukkan ke kantong. Masih ada ${sisa} yang cocok; tekan tombol ini lagi.`
        : `${berhasil} transaksi dimasukkan ke kantong sesuai aturan.`,
  };
}

// ---------------------------------------------------------------------
// Isi contoh (SIMULASI): empat transaksi karangan masuk ke kotak masuk
// ---------------------------------------------------------------------
export async function isiContohKotakMasuk(
  _state: HasilAksi,
  formData: FormData,
): Promise<HasilAksi> {
  const rt = ambilTeks(formData, "rt");
  if (!adalahUuid(rt)) return { galat: PESAN_RT };

  const { supabase } = await wajibLogin();
  const { data, error } = await supabase.rpc("impor_transaksi", {
    p_rumah_tangga_id: rt,
    p_baris: buatContohKotakMasuk(hariIniWib()),
  });
  if (error) return { galat: terjemahkanGalatDb(error) };

  const hasil = (Array.isArray(data) ? data[0] : data) as
    | { ke_kotak_masuk?: number; dilewati?: number }
    | null;
  segarkan();
  if ((hasil?.ke_kotak_masuk ?? 0) === 0) {
    return { sukses: "Contoh hari ini sudah pernah dimasukkan." };
  }
  return { sukses: `${hasil?.ke_kotak_masuk} transaksi contoh masuk ke kotak masuk.` };
}

// ---------------------------------------------------------------------
// Aturan kata kunci
// ---------------------------------------------------------------------
export async function tambahAturan(
  _state: HasilAksi,
  formData: FormData,
): Promise<HasilAksi> {
  const rt = ambilTeks(formData, "rt");
  const kataTeks = ambilTeks(formData, "kata_kunci");
  const kantongTeks = ambilTeks(formData, "kantong_id");
  const nilai = { kata_kunci: kataTeks, kantong_id: kantongTeks };

  if (!adalahUuid(rt)) return { galat: PESAN_RT };
  const kata = periksaKataKunci(kataTeks);
  if ("galat" in kata) return { galat: kata.galat, nilai };
  const kantong = periksaKantong(kantongTeks);
  if ("galat" in kantong) return { galat: kantong.galat, nilai };

  const { supabase } = await wajibLogin();
  const { error } = await supabase.from("aturan_kata_kunci").insert({
    rumah_tangga_id: rt,
    kata_kunci: kata.nilai,
    kantong_id: kantong.nilai,
  });
  if (error) return { galat: terjemahkanGalatDb(error), nilai };

  segarkan();
  return { sukses: `Aturan "${kata.nilai}" ditambahkan.` };
}

export async function hapusAturan(
  _state: HasilAksi,
  formData: FormData,
): Promise<HasilAksi> {
  const rt = ambilTeks(formData, "rt");
  const id = ambilTeks(formData, "aturan_id");
  if (!adalahUuid(rt)) return { galat: PESAN_RT };
  if (!adalahUuid(id)) return { galat: "Aturan tidak dikenali. Muat ulang halaman." };

  const { supabase } = await wajibLogin();
  const { data, error } = await supabase
    .from("aturan_kata_kunci")
    .delete()
    .eq("id", id)
    .eq("rumah_tangga_id", rt)
    .select("id");
  if (error) return { galat: terjemahkanGalatDb(error) };
  if (!data || data.length === 0) {
    return { galat: "Aturan sudah tidak ada. Muat ulang halaman." };
  }

  segarkan();
  return { sukses: "Aturan dihapus." };
}

// ---------------------------------------------------------------------
// Sumber email
// ---------------------------------------------------------------------
export async function tambahSumber(
  _state: HasilAksi,
  formData: FormData,
): Promise<HasilAksi> {
  const rt = ambilTeks(formData, "rt");
  const namaTeks = ambilTeks(formData, "nama");
  const alamatTeks = ambilTeks(formData, "alamat");
  const nilai = { nama: namaTeks, alamat: alamatTeks };

  if (!adalahUuid(rt)) return { galat: PESAN_RT };
  const nama = periksaNamaSumber(namaTeks);
  if ("galat" in nama) return { galat: nama.galat, nilai };
  const alamat = periksaAlamatSumber(alamatTeks);
  if ("galat" in alamat) return { galat: alamat.galat, nilai };

  const { supabase } = await wajibLogin();
  const { error } = await supabase.from("sumber_email").insert({
    rumah_tangga_id: rt,
    nama: nama.nilai,
    alamat: alamat.nilai,
  });
  if (error) return { galat: terjemahkanGalatDb(error), nilai };

  segarkan();
  return { sukses: `Sumber "${nama.nilai}" ditambahkan.` };
}

export async function hapusSumber(
  _state: HasilAksi,
  formData: FormData,
): Promise<HasilAksi> {
  const rt = ambilTeks(formData, "rt");
  const id = ambilTeks(formData, "sumber_id");
  if (!adalahUuid(rt)) return { galat: PESAN_RT };
  if (!adalahUuid(id)) return { galat: "Sumber tidak dikenali. Muat ulang halaman." };

  const { supabase } = await wajibLogin();
  const { data, error } = await supabase
    .from("sumber_email")
    .delete()
    .eq("id", id)
    .eq("rumah_tangga_id", rt)
    .select("id");
  if (error) return { galat: terjemahkanGalatDb(error) };
  if (!data || data.length === 0) {
    return { galat: "Sumber sudah tidak ada. Muat ulang halaman." };
  }

  segarkan();
  return { sukses: "Sumber dihapus." };
}

// ---------------------------------------------------------------------
// Impor dari Google Sheet (dipanggil langsung oleh komponen ImporGoogle)
// ---------------------------------------------------------------------
export type HasilImpor =
  | { galat: string }
  | { keTransaksi: number; keKotakMasuk: number; dilewati: number };

// Isi tiap baris diperiksa oleh impor_transaksi() di database (satu baris
// salah = seluruh panggilan ditolak). Di sini hanya bentuk luarnya, dan hanya
// kolom yang dikenal yang diteruskan.
export async function imporBaris(rt: string, baris: BarisImpor[]): Promise<HasilImpor> {
  if (!adalahUuid(rt)) return { galat: PESAN_RT };
  if (
    !Array.isArray(baris) ||
    baris.length < 1 ||
    baris.length > MAKS_BARIS_IMPOR ||
    !baris.every((b) => typeof b === "object" && b !== null)
  ) {
    return { galat: terjemahkanGalatDb({ message: "baris_tidak_valid" }) };
  }

  const { supabase } = await wajibLogin();
  const { data, error } = await supabase.rpc("impor_transaksi", {
    p_rumah_tangga_id: rt,
    p_baris: baris.map((b) => ({
      kunci: b.kunci,
      tanggal: b.tanggal,
      jumlah: b.jumlah,
      catatan: b.catatan,
      sumber: b.sumber,
      kantong_id: b.kantong_id,
    })),
  });
  if (error) return { galat: terjemahkanGalatDb(error) };

  const h = (Array.isArray(data) ? data[0] : data) as {
    ke_transaksi?: number;
    ke_kotak_masuk?: number;
    dilewati?: number;
  } | null;
  segarkan();
  return {
    keTransaksi: h?.ke_transaksi ?? 0,
    keKotakMasuk: h?.ke_kotak_masuk ?? 0,
    dilewati: h?.dilewati ?? 0,
  };
}
