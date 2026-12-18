"use server";

// Dua pilihan bagi pengguna yang belum punya rumah tangga: buat baru, atau gabung pakai kode.
// Keduanya memanggil fungsi di database (RPC), bukan menulis tabel langsung:
// itulah yang menjamin aturan (kode sekali pakai, maks 4 anggota, dst)
// tidak bisa dilewati. Lihat supabase/migrations/20261218000003_fungsi_rpc.sql.

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import {
  ambilTeks,
  terjemahkanGalatDb,
  type HasilAksi,
} from "@/lib/aksi";
import { MAKS_NAMA, namaValid } from "@/lib/konstanta";
import { wajibLogin } from "@/lib/rumah-tangga";

export async function buatRumahTangga(
  _state: HasilAksi,
  formData: FormData,
): Promise<HasilAksi> {
  const nama = ambilTeks(formData, "nama").trim();
  const nilai = { nama };

  if (!namaValid(nama)) {
    return {
      galat: `Nama harus 1 sampai ${MAKS_NAMA} karakter dan tanpa karakter tak terlihat.`,
      nilai,
    };
  }

  const { supabase } = await wajibLogin();
  const { data, error } = await supabase.rpc("buat_rumah_tangga", {
    p_nama: nama,
  });
  if (error || typeof data !== "string") {
    return {
      galat: terjemahkanGalatDb(error ?? {}),
      nilai,
    };
  }

  revalidatePath("/", "layout");
  // redirect() dipanggil terakhir dan di luar try/catch (ia bekerja dengan "melempar").
  redirect(`/?rt=${data}`);
}

export async function gabungRumahTangga(
  _state: HasilAksi,
  formData: FormData,
): Promise<HasilAksi> {
  const kode = ambilTeks(formData, "kode").trim();
  const nilai = { kode };

  // Batas panjang hanya agar ketikan ngawur yang sangat panjang tidak diproses.
  if (kode.length < 1 || kode.length > 64) {
    return { galat: "Isi kode undangan terlebih dahulu.", nilai };
  }

  const { supabase } = await wajibLogin();
  const { data, error } = await supabase.rpc("gabung_dengan_kode", {
    p_kode: kode,
  });
  if (error) return { galat: terjemahkanGalatDb(error), nilai };

  // Sejak migrasi 4, fungsi mengembalikan satu baris: { hasil, id_rumah_tangga }.
  // `hasil` = "ok" atau kata kunci penolakan (mis. "kode_sudah_dipakai").
  const baris = Array.isArray(data) ? data[0] : data;
  if (!baris || typeof baris !== "object") {
    return { galat: terjemahkanGalatDb({}), nilai };
  }
  const { hasil, id_rumah_tangga: idRt } = baris as {
    hasil?: unknown;
    id_rumah_tangga?: unknown;
  };
  if (hasil !== "ok") {
    return {
      galat: terjemahkanGalatDb({
        message: typeof hasil === "string" ? hasil : undefined,
      }),
      nilai,
    };
  }
  if (typeof idRt !== "string") return { galat: terjemahkanGalatDb({}), nilai };

  revalidatePath("/", "layout");
  redirect(`/?rt=${idRt}`);
}
