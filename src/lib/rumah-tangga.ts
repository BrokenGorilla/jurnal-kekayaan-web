import { redirect } from "next/navigation";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { adalahUuid, terjemahkanGalatDb } from "@/lib/aksi";

export type Peran = "pembuat" | "anggota";

export type RumahTangga = {
  id: string;
  nama: string;
  peran: Peran;
};

// Pemeriksaan login untuk SERVER ACTION. Belum login -> /masuk.
// getUser() bertanya langsung ke Supabase, jadi sesi yang sudah dicabut
// (mis. pengguna keluar dari perangkat lain) langsung ditolak.
// Dipakai di SETIAP aksi, karena Server Action bisa dipanggil langsung
// (bukan hanya lewat tombol), jadi tidak boleh percaya halaman sebelumnya.
export async function wajibLogin(): Promise<{
  supabase: SupabaseClient;
  user: User;
}> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/masuk");
  return { supabase, user };
}

// Pemeriksaan login untuk HALAMAN (hanya membaca). Belum login -> /masuk.
// getClaims() memeriksa tanda tangan dan masa berlaku token. Kalau project
// memakai kunci asimetris (ECC/RSA), itu dilakukan di server ini tanpa bertanya
// ke Supabase; kalau masih kunci lama (HS256), otomatis bertanya ke Supabase.
//
// getClaims() TIDAK tahu kalau sesi sudah dicabut. Itu aman di sini karena
// src/proxy.ts sudah memanggil getUser() untuk permintaan halaman yang sama.
// Jadi: jangan pakai fungsi ini di Server Action, dan jangan mengganti
// getUser() di proxy tanpa memikirkan ulang fungsi ini.
async function wajibLoginHalaman(): Promise<{
  supabase: SupabaseClient;
  user: { id: string };
}> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  // "sub" (subject) = id pengguna di dalam token.
  const id = data?.claims.sub;
  if (!id) redirect("/masuk");
  return { supabase, user: { id } };
}

export type Konteks = {
  supabase: SupabaseClient;
  // Hanya id: halaman tidak butuh data akun yang lain.
  user: { id: string };
  // Rumah tangga tempat pengguna menjadi anggota. Sejak migrasi 6 (satu
  // pengguna = satu rumah tangga) isinya paling banyak SATU. Tetap berupa
  // daftar agar kode lama tidak perlu dirombak; kalau suatu saat aturannya
  // dilonggarkan lagi, bentuk ini sudah siap.
  daftar: RumahTangga[];
  // Rumah tangga yang sedang dibuka. Karena daftar paling banyak satu isi,
  // ini sama dengan satu-satunya rumah tangga pengguna (atau null bila belum
  // punya). ?rt=... di alamat sekarang praktis tidak berpengaruh: nilai yang
  // bukan milik pengguna selalu diabaikan.
  aktif: RumahTangga | null;
  // Pesan kalau database gagal dibaca (mis. migrasi belum dijalankan).
  galat?: string;
};

// Dipakai HALAMAN: memuat siapa yang login + rumah tangganya. `rt` = nilai ?rt= dari alamat.
// Data rumah tangga lain TIDAK mungkin ikut: database (RLS) tidak
// mengembalikannya, jadi di sini pun tidak perlu disaring ulang.
export async function muatKonteks(rt: unknown): Promise<Konteks> {
  const { supabase, user } = await wajibLoginHalaman();

  // SATU query: baris keanggotaan saya, sekaligus nama rumah tangganya.
  // Tulisan rumah_tangga(id, nama) meminta Supabase mengikuti kunci asing
  // rumah_tangga_id dan menyertakan baris yang ditunjuk. RLS tetap berlaku di
  // KEDUA tabel: kalau rumah tangganya tidak boleh dilihat, isinya null.
  const { data, error } = await supabase
    .from("anggota_rumah_tangga")
    .select("peran, rumah_tangga(id, nama)")
    .eq("user_id", user.id)
    .order("bergabung_pada", { ascending: true });

  if (error) {
    return {
      supabase,
      user,
      daftar: [],
      aktif: null,
      galat: terjemahkanGalatDb(error),
    };
  }

  // Tanpa tipe database, TypeScript mengira rumah_tangga berupa daftar.
  // Sebenarnya satu objek, karena satu keanggotaan menunjuk satu rumah tangga.
  const baris = (data ?? []) as unknown as {
    peran: Peran;
    rumah_tangga: { id: string; nama: string } | null;
  }[];
  const daftar: RumahTangga[] = [];
  for (const { peran, rumah_tangga: rumah } of baris) {
    if (rumah) daftar.push({ id: rumah.id, nama: rumah.nama, peran });
  }

  const dipilih = adalahUuid(rt) ? daftar.find((d) => d.id === rt) : undefined;
  return { supabase, user, daftar, aktif: dipilih ?? daftar[0] ?? null };
}

// Mengambil nilai ?rt= dari searchParams (bisa berupa teks atau daftar teks).
export function ambilRt(
  searchParams: Record<string, string | string[] | undefined>,
): string | undefined {
  const rt = searchParams.rt;
  return Array.isArray(rt) ? rt[0] : rt;
}
