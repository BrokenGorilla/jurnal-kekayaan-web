"use server";

// "Server Action" = fungsi yang berjalan di server (bukan di browser) saat
// formulir dikirim. Password dikirim langsung ke Supabase lewat server kita
// dan tidak pernah disimpan di kode kita.

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

// Bentuk hasil yang dikembalikan ke formulir (untuk menampilkan pesan).
export type FormState = {
  galat?: string; // pesan kesalahan (merah)
  sukses?: string; // pesan berhasil (hijau)
  email?: string; // email yang tadi diketik, agar tidak hilang saat galat
};

const PESAN_UMUM = "Terjadi masalah. Coba lagi beberapa saat lagi.";

// Menerjemahkan kode error Supabase ke bahasa Indonesia yang ramah.
function terjemahkanGalat(error: { code?: string; message?: string }): string {
  switch (error.code) {
    case "invalid_credentials":
      return "Email atau kata sandi salah.";
    case "email_not_confirmed":
      return "Email belum dikonfirmasi. Buka email Anda dan klik tautan konfirmasi.";
    case "user_already_exists":
    case "email_exists":
      return "Email ini sudah terdaftar. Silakan masuk.";
    case "weak_password":
      return "Kata sandi terlalu lemah. Gunakan minimal 8 karakter.";
    case "signup_disabled":
      return "Pendaftaran sedang dinonaktifkan.";
    case "over_request_rate_limit":
    case "over_email_send_rate_limit":
      return "Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.";
    default:
      return PESAN_UMUM;
  }
}

function ambilEmailDanPassword(formData: FormData) {
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  const password = String(formData.get("password") ?? "");
  return { email, password };
}

const POLA_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Alamat situs saat ini (dipakai untuk tautan di email konfirmasi).
//
// Urutan pilihan:
// 1. NEXT_PUBLIC_SITE_URL (kalau diisi di Vercel): paling aman, tidak bisa dipalsukan.
// 2. Kalau tidak: dari header Host milik server. Header "Origin" sengaja TIDAK
//    dipakai lagi karena dikirim oleh pihak pengirim permintaan.
// Catatan: Supabase tetap hanya menerima alamat yang terdaftar di
// Authentication -> URL Configuration -> Redirect URLs.
async function alamatSitus(): Promise<string> {
  const tetap = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (tetap) {
    try {
      const u = new URL(tetap);
      if (u.protocol === "https:" || u.hostname === "localhost") return u.origin;
    } catch {
      // alamat tidak valid -> abaikan, pakai cara cadangan di bawah
    }
  }
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "http";
  return `${proto}://${host}`;
}

export async function masuk(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const { email, password } = ambilEmailDanPassword(formData);

  if (!POLA_EMAIL.test(email)) {
    return { galat: "Format email belum benar.", email };
  }
  if (!password) {
    return { galat: "Kata sandi wajib diisi.", email };
  }

  let galat: { code?: string; message?: string } | null = null;
  try {
    const supabase = await createClient();
    const hasil = await supabase.auth.signInWithPassword({ email, password });
    galat = hasil.error;
  } catch {
    return { galat: PESAN_UMUM, email };
  }

  if (galat) return { galat: terjemahkanGalat(galat), email };

  // redirect() sengaja dipanggil di luar try/catch (ia bekerja dengan "melempar").
  redirect("/");
}

export async function daftar(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const { email, password } = ambilEmailDanPassword(formData);
  const ulangi = String(formData.get("ulangi") ?? "");

  if (!POLA_EMAIL.test(email)) {
    return { galat: "Format email belum benar.", email };
  }
  if (password.length < 8) {
    return { galat: "Kata sandi minimal 8 karakter.", email };
  }
  if (password !== ulangi) {
    return { galat: "Kata sandi dan ulangi kata sandi tidak sama.", email };
  }

  let galat: { code?: string; message?: string } | null = null;
  let sudahLogin = false;
  try {
    const supabase = await createClient();
    const hasil = await supabase.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: `${await alamatSitus()}/auth/callback` },
    });
    galat = hasil.error;
    // Jika konfirmasi email dimatikan di Supabase, pengguna langsung login.
    sudahLogin = Boolean(hasil.data.session);
  } catch {
    return { galat: PESAN_UMUM, email };
  }

  if (galat) return { galat: terjemahkanGalat(galat), email };
  if (sudahLogin) redirect("/");

  return {
    sukses:
      "Pendaftaran berhasil. Kami mengirim tautan konfirmasi ke email Anda. " +
      "Buka email itu, klik tautannya, lalu masuk.",
  };
}

export async function keluar() {
  try {
    const supabase = await createClient();
    await supabase.auth.signOut();
  } catch {
    // Jika gagal menghubungi Supabase, tetap arahkan ke halaman masuk.
  }
  redirect("/masuk");
}
