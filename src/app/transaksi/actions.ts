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
import { formatRupiah, pesanGalatRupiah, periksaRupiah } from "@/lib/format";
import {
  catatanValid,
  MAKS_CATATAN,
  MAKS_JUMLAH_TRANSAKSI,
  TANGGAL_PALING_AWAL,
} from "@/lib/konstanta";
import { wajibLogin } from "@/lib/rumah-tangga";
import { hariIniWib, tanggalNyata } from "@/lib/waktu";

const PESAN_RT = "Rumah tangga tidak dikenali. Muat ulang halaman.";

type Isian = {
  kantongId: string;
  jumlah: number;
  catatan: string | null;
  tanggal: string;
};

// Membaca & memeriksa isian formulir transaksi (dipakai tambah dan ubah).
function bacaIsianTransaksi(
  formData: FormData,
): { galat: string; nilai: Record<string, string> } | Isian {
  const kantongId = ambilTeks(formData, "kantong_id");
  const jumlahTeks = ambilTeks(formData, "jumlah").trim();
  const catatan = ambilTeks(formData, "catatan").trim();
  const tanggal = ambilTeks(formData, "tanggal").trim();
  const nilai = {
    kantong_id: kantongId,
    jumlah: jumlahTeks,
    catatan,
    tanggal,
  };

  if (!adalahUuid(kantongId)) {
    return { galat: "Pilih kantong terlebih dahulu.", nilai };
  }

  const hasilJumlah = periksaRupiah(jumlahTeks);
  if ("alasan" in hasilJumlah) {
    // Angka raksasa: pakai pesan yang menyebut batas per transaksi.
    const galat =
      hasilJumlah.alasan === "terlalu_besar"
        ? `Jumlah terlalu besar. Paling besar ${formatRupiah(MAKS_JUMLAH_TRANSAKSI)} per transaksi.`
        : pesanGalatRupiah(hasilJumlah.alasan, "Jumlah");
    return { galat, nilai };
  }
  const jumlah = hasilJumlah.angka;
  if (jumlah <= 0) {
    return { galat: "Jumlah harus lebih dari Rp0.", nilai };
  }
  if (jumlah > MAKS_JUMLAH_TRANSAKSI) {
    return {
      galat: `Jumlah terlalu besar. Paling besar ${formatRupiah(MAKS_JUMLAH_TRANSAKSI)} per transaksi.`,
      nilai,
    };
  }

  if (!catatanValid(catatan)) {
    return {
      galat: `Catatan maksimal ${MAKS_CATATAN} karakter, tanpa baris baru atau karakter tak terlihat.`,
      nilai,
    };
  }

  if (!tanggalNyata(tanggal)) {
    return { galat: "Tanggal tidak valid. Pilih tanggal dari kalender.", nilai };
  }
  if (tanggal < TANGGAL_PALING_AWAL) {
    return { galat: "Tanggal tidak boleh sebelum tahun 2000.", nilai };
  }
  // "Hari ini" menurut Jakarta, bukan jam server (UTC).
  if (tanggal > hariIniWib()) {
    return {
      galat: "Tanggal tidak boleh di masa depan (menurut waktu Jakarta).",
      nilai,
    };
  }

  return { kantongId, jumlah, catatan: catatan === "" ? null : catatan, tanggal };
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

export async function ubahTransaksi(
  _state: HasilAksi,
  formData: FormData,
): Promise<HasilAksi> {
  const rt = ambilTeks(formData, "rt");
  const id = ambilTeks(formData, "transaksi_id");
  if (!adalahUuid(rt) || !adalahUuid(id)) return { galat: PESAN_RT };

  const isian = bacaIsianTransaksi(formData);
  if ("galat" in isian) return isian;

  const { supabase } = await wajibLogin();
  const { data, error } = await supabase
    .from("transaksi")
    .update({
      kantong_id: isian.kantongId,
      jumlah: isian.jumlah,
      catatan: isian.catatan,
      tanggal: isian.tanggal,
    })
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
