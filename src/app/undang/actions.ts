"use server";

// Aksi kode undangan (hanya pembuat rumah tangga; ditegakkan database).

import { revalidatePath } from "next/cache";
import {
  adalahUuid,
  ambilTeks,
  terjemahkanGalatDb,
  type HasilAksi,
} from "@/lib/aksi";
import { wajibLogin } from "@/lib/rumah-tangga";

const PESAN_RT = "Rumah tangga tidak dikenali. Muat ulang halaman.";

export async function buatKodeUndangan(
  _state: HasilAksi,
  formData: FormData,
): Promise<HasilAksi> {
  const rt = ambilTeks(formData, "rt");
  if (!adalahUuid(rt)) return { galat: PESAN_RT };

  const { supabase } = await wajibLogin();
  const { error } = await supabase.rpc("buat_kode_undangan", {
    p_rumah_tangga_id: rt,
  });
  if (error) return { galat: terjemahkanGalatDb(error) };

  revalidatePath("/", "layout");
  return { sukses: "Kode baru dibuat. Lihat di daftar di bawah." };
}

export async function batalkanKodeUndangan(
  _state: HasilAksi,
  formData: FormData,
): Promise<HasilAksi> {
  const rt = ambilTeks(formData, "rt");
  const id = ambilTeks(formData, "kode_id");
  if (!adalahUuid(rt) || !adalahUuid(id)) return { galat: PESAN_RT };

  const { supabase } = await wajibLogin();
  const { data, error } = await supabase
    .from("kode_undangan")
    .delete()
    .eq("id", id)
    .eq("rumah_tangga_id", rt)
    .select("id");
  if (error) return { galat: terjemahkanGalatDb(error) };
  if (!data || data.length === 0) {
    return { galat: "Kode tidak ditemukan atau sudah terpakai." };
  }

  revalidatePath("/", "layout");
  return { sukses: "Kode dibatalkan." };
}

// Mengeluarkan satu anggota. Yang berhak hanya pembuat; ditegakkan oleh
// fungsi database keluarkan_anggota (migrasi 5), bukan oleh kode ini.
export async function keluarkanAnggota(
  _state: HasilAksi,
  formData: FormData,
): Promise<HasilAksi> {
  const rt = ambilTeks(formData, "rt");
  const pengguna = ambilTeks(formData, "pengguna_id");
  if (!adalahUuid(rt) || !adalahUuid(pengguna)) return { galat: PESAN_RT };

  const { supabase } = await wajibLogin();
  const { error } = await supabase.rpc("keluarkan_anggota", {
    p_rumah_tangga_id: rt,
    p_user_id: pengguna,
  });
  if (error) return { galat: terjemahkanGalatDb(error) };

  revalidatePath("/", "layout");
  return { sukses: "Anggota sudah dikeluarkan." };
}
