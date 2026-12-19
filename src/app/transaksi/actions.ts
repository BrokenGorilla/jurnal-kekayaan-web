"use server";

// Aksi untuk transaksi: tambah, ubah, hapus.
// Penjagaan ada di DUA lapis, seperti kantong:
//   1. Di sini: memeriksa login dan bentuk isian (pesan galat yang ramah).
//   2. Di database (migrasi 7): RLS (hanya anggota rumah tangga itu), kunci
//      gabungan (kantong harus milik rumah tangga yang sama), aturan data
//      (jumlah, catatan, tanggal), dan batas 1.000 transaksi.
// Perhatikan: kolom `dicatat_oleh` TIDAK dikirim dari sini. Database yang
// mengisinya dari pengguna yang login; klien tidak diberi izin menulisnya.

import { revalidatePath } from "next/cache";
import {
  adalahUuid,
  ambilTeks,
  terjemahkanGalatDb,
  type HasilAksi,
} from "@/lib/aksi";
import { formatRupiah } from "@/lib/format";
import { wajibLogin } from "@/lib/rumah-tangga";
import {
  periksaCatatan,
  periksaJumlah,
  periksaKantong,
  periksaTanggal,
  susunPerubahan,
  type KolomTransaksi,
} from "@/lib/transaksi";
import { hariIniWib } from "@/lib/waktu";

const PESAN_RT = "Rumah tangga tidak dikenali. Muat ulang halaman.";

type Isian = {
  kantongId: string;
  jumlah: number;
  catatan: string | null;
  tanggal: string;
};

// Membaca & memeriksa isian formulir TAMBAH transaksi (semua isian wajib ada).
// Aturan tiap isian ada di src/lib/transaksi.ts (dipakai juga oleh "ubah").
function bacaIsianTransaksi(
  formData: FormData,
): { galat: string; nilai: Record<string, string> } | Isian {
  const kantongTeks = ambilTeks(formData, "kantong_id");
  const jumlahTeks = ambilTeks(formData, "jumlah").trim();
  const catatanTeks = ambilTeks(formData, "catatan").trim();
  const tanggalTeks = ambilTeks(formData, "tanggal").trim();
  const nilai = {
    kantong_id: kantongTeks,
    jumlah: jumlahTeks,
    catatan: catatanTeks,
    tanggal: tanggalTeks,
  };

  const kantong = periksaKantong(kantongTeks);
  if ("galat" in kantong) return { galat: kantong.galat, nilai };
  const jumlah = periksaJumlah(jumlahTeks);
  if ("galat" in jumlah) return { galat: jumlah.galat, nilai };
  const catatan = periksaCatatan(catatanTeks);
  if ("galat" in catatan) return { galat: catatan.galat, nilai };
  // "Hari ini" menurut Jakarta, bukan jam server (UTC).
  const tanggal = periksaTanggal(tanggalTeks, hariIniWib());
  if ("galat" in tanggal) return { galat: tanggal.galat, nilai };

  return {
    kantongId: kantong.nilai,
    jumlah: jumlah.nilai,
    catatan: catatan.nilai,
    tanggal: tanggal.nilai,
  };
}

export async function tambahTransaksi(
  _state: HasilAksi,
  formData: FormData,
): Promise<HasilAksi> {
  const rt = ambilTeks(formData, "rt");
  if (!adalahUuid(rt)) return { galat: PESAN_RT };

  const isian = bacaIsianTransaksi(formData);
  if ("galat" in isian) return isian;

  const { supabase } = await wajibLogin();
  const { error } = await supabase.from("transaksi").insert({
    rumah_tangga_id: rt,
    kantong_id: isian.kantongId,
    jumlah: isian.jumlah,
    catatan: isian.catatan,
    tanggal: isian.tanggal,
  });
  if (error) {
    return {
      galat: terjemahkanGalatDb(error),
      nilai: {
        kantong_id: isian.kantongId,
        jumlah: String(isian.jumlah),
        catatan: isian.catatan ?? "",
        tanggal: isian.tanggal,
      },
    };
  }

  revalidatePath("/", "layout");
  return { sukses: `Transaksi ${formatRupiah(isian.jumlah)} dicatat.` };
}

// Ubah transaksi SEBAGIAN: hanya kolom yang dikirim yang diperiksa dan
// diubah (kantong_id, jumlah, catatan, tanggal). Kolom yang tidak dikirim
// tidak disentuh, jadi perubahan orang lain pada kolom itu tidak tertimpa.
export async function ubahTransaksi(
  _state: HasilAksi,
  formData: FormData,
): Promise<HasilAksi> {
  const rt = ambilTeks(formData, "rt");
  const id = ambilTeks(formData, "transaksi_id");
  if (!adalahUuid(rt) || !adalahUuid(id)) return { galat: PESAN_RT };

  const isian: Partial<Record<KolomTransaksi, string>> = {};
  for (const kolom of ["kantong_id", "jumlah", "catatan", "tanggal"] as const) {
    if (formData.has(kolom)) isian[kolom] = ambilTeks(formData, kolom);
  }
  const hasil = susunPerubahan(isian, hariIniWib());
  if ("galat" in hasil) return { galat: hasil.galat };

  const { supabase } = await wajibLogin();
  const { data, error } = await supabase
    .from("transaksi")
    .update(hasil.perubahan)
    .eq("id", id)
    .eq("rumah_tangga_id", rt)
    .select("id");
  if (error) return { galat: terjemahkanGalatDb(error) };
  // Nol baris = transaksi tidak ada (atau bukan milik rumah tangga Anda).
  if (!data || data.length === 0) {
    return { galat: "Transaksi tidak ditemukan. Mungkin sudah dihapus." };
  }

  revalidatePath("/", "layout");
  return { sukses: "Perubahan disimpan." };
}

export async function hapusTransaksi(
  _state: HasilAksi,
  formData: FormData,
): Promise<HasilAksi> {
  const rt = ambilTeks(formData, "rt");
  const id = ambilTeks(formData, "transaksi_id");
  if (!adalahUuid(rt) || !adalahUuid(id)) return { galat: PESAN_RT };

  const { supabase } = await wajibLogin();
  const { data, error } = await supabase
    .from("transaksi")
    .delete()
    .eq("id", id)
    .eq("rumah_tangga_id", rt)
    .select("id");
  if (error) return { galat: terjemahkanGalatDb(error) };
  if (!data || data.length === 0) {
    return { galat: "Transaksi tidak ditemukan. Mungkin sudah dihapus." };
  }

  revalidatePath("/", "layout");
  return { sukses: "Transaksi dihapus." };
}
