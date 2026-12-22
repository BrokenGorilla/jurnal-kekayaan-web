"use server";

// Aksi untuk kantong: contoh, tambah, ubah, hapus.
// Penjagaan ada di DUA lapis:
//   1. Di sini: memeriksa login dan bentuk isian.
//   2. Di database (RLS): hanya anggota rumah tangga itu yang boleh menyentuh
//      kantongnya. Jadi walau seseorang mengirim id kantong orang lain
//      secara manual, database menolaknya / tidak menemukannya.

import { revalidatePath } from "next/cache";
import {
  adalahUuid,
  ambilTeks,
  terjemahkanGalatDb,
  type HasilAksi,
} from "@/lib/aksi";
import { pesanGalatRupiah, periksaRupiah } from "@/lib/format";
import { MAKS_NAMA, namaValid } from "@/lib/konstanta";
import {
  susunPerubahanKantong,
  type KolomKantong,
} from "@/lib/kantong";
import { wajibLogin } from "@/lib/rumah-tangga";

const PESAN_RT = "Rumah tangga tidak dikenali. Muat ulang halaman.";

// Membaca & memeriksa isian formulir kantong (dipakai tambah dan ubah).
function bacaIsianKantong(formData: FormData):
  | { galat: string; nilai: Record<string, string> }
  | { nama: string; limit: number; variabel: boolean } {
  const nama = ambilTeks(formData, "nama").trim();
  const limitTeks = ambilTeks(formData, "limit_bulanan").trim();
  const variabel = formData.get("variabel") === "on";
  const nilai = {
    nama,
    limit_bulanan: limitTeks,
    variabel: variabel ? "on" : "",
  };

  if (!namaValid(nama)) {
    return {
      galat: `Nama kantong harus 1 sampai ${MAKS_NAMA} karakter dan tanpa karakter tak terlihat.`,
      nilai,
    };
  }
  const hasilLimit = periksaRupiah(limitTeks);
  if ("alasan" in hasilLimit) {
    return {
      galat: pesanGalatRupiah(hasilLimit.alasan, "Limit bulanan"),
      nilai,
    };
  }
  return { nama, limit: hasilLimit.angka, variabel };
}

export async function pakaiContohKantong(
  _state: HasilAksi,
  formData: FormData,
): Promise<HasilAksi> {
  const rt = ambilTeks(formData, "rt");
  if (!adalahUuid(rt)) return { galat: PESAN_RT };

  const { supabase } = await wajibLogin();
  const { error } = await supabase.rpc("pakai_contoh_kantong", {
    p_rumah_tangga_id: rt,
  });
  if (error) return { galat: terjemahkanGalatDb(error) };

  revalidatePath("/", "layout");
  return { sukses: "Kantong contoh sudah dibuat." };
}

export async function tambahKantong(
  _state: HasilAksi,
  formData: FormData,
): Promise<HasilAksi> {
  const rt = ambilTeks(formData, "rt");
  if (!adalahUuid(rt)) return { galat: PESAN_RT };

  const isian = bacaIsianKantong(formData);
  if ("galat" in isian) return isian;

  const { supabase } = await wajibLogin();

  // Kantong baru ditaruh paling bawah: urutan = urutan terbesar + 1.
  const { data: terakhir } = await supabase
    .from("kantong")
    .select("urutan")
    .eq("rumah_tangga_id", rt)
    .order("urutan", { ascending: false })
    .limit(1);
  const urutan = ((terakhir?.[0]?.urutan as number | undefined) ?? 0) + 1;

  const { error } = await supabase.from("kantong").insert({
    rumah_tangga_id: rt,
    nama: isian.nama,
    limit_bulanan: isian.limit,
    variabel: isian.variabel,
    urutan,
  });
  if (error) {
    return {
      galat: terjemahkanGalatDb(error),
      nilai: {
        nama: isian.nama,
        limit_bulanan: String(isian.limit),
        variabel: isian.variabel ? "on" : "",
      },
    };
  }

  revalidatePath("/", "layout");
  return { sukses: `Kantong "${isian.nama}" ditambahkan.` };
}

export async function ubahKantong(
  _state: HasilAksi,
  formData: FormData,
): Promise<HasilAksi> {
  const rt = ambilTeks(formData, "rt");
  const id = ambilTeks(formData, "kantong_id");
  if (!adalahUuid(rt) || !adalahUuid(id)) return { galat: PESAN_RT };

  const isian = bacaIsianKantong(formData);
  if ("galat" in isian) return isian;

  const { supabase } = await wajibLogin();
  const { data, error } = await supabase
    .from("kantong")
    .update({
      nama: isian.nama,
      limit_bulanan: isian.limit,
      variabel: isian.variabel,
    })
    .eq("id", id)
    .eq("rumah_tangga_id", rt)
    .select("id");
  if (error) return { galat: terjemahkanGalatDb(error) };
  // Nol baris = kantong tidak ada (atau bukan milik rumah tangga Anda).
  if (!data || data.length === 0) {
    return { galat: "Kantong tidak ditemukan. Mungkin sudah dihapus." };
  }

  revalidatePath("/", "layout");
  return { sukses: "Perubahan disimpan." };
}

// Ubah SEBAGIAN kantong (dipakai lembar "Kelola" di halaman detail): hanya
// kolom yang dikirim yang diperiksa dan diubah. ubahKantong di atas tetap
// dipakai halaman Kelola kantong dan tidak berubah.
export async function ubahKantongSebagian(
  _state: HasilAksi,
  formData: FormData,
): Promise<HasilAksi> {
  const rt = ambilTeks(formData, "rt");
  const id = ambilTeks(formData, "kantong_id");
  if (!adalahUuid(rt) || !adalahUuid(id)) return { galat: PESAN_RT };

  const isian: Partial<Record<KolomKantong, string>> = {};
  for (const kolom of ["nama", "limit_bulanan", "variabel", "ikon"] as const) {
    if (formData.has(kolom)) isian[kolom] = ambilTeks(formData, kolom);
  }
  const hasil = susunPerubahanKantong(isian);
  if ("galat" in hasil) return { galat: hasil.galat };

  const { supabase } = await wajibLogin();
  const { data, error } = await supabase
    .from("kantong")
    .update(hasil.perubahan)
    .eq("id", id)
    .eq("rumah_tangga_id", rt)
    .select("id");
  if (error) return { galat: terjemahkanGalatDb(error) };
  if (!data || data.length === 0) {
    return { galat: "Kantong tidak ditemukan. Mungkin sudah dihapus." };
  }

  revalidatePath("/", "layout");
  return { sukses: "Perubahan disimpan." };
}

export async function hapusKantong(
  _state: HasilAksi,
  formData: FormData,
): Promise<HasilAksi> {
  const rt = ambilTeks(formData, "rt");
  const id = ambilTeks(formData, "kantong_id");
  if (!adalahUuid(rt) || !adalahUuid(id)) return { galat: PESAN_RT };

  const { supabase } = await wajibLogin();
  const { data, error } = await supabase
    .from("kantong")
    .delete()
    .eq("id", id)
    .eq("rumah_tangga_id", rt)
    .select("id");
  if (error) return { galat: terjemahkanGalatDb(error) };
  if (!data || data.length === 0) {
    return { galat: "Kantong tidak ditemukan. Mungkin sudah dihapus." };
  }

  revalidatePath("/", "layout");
  return { sukses: "Kantong dihapus." };
}
