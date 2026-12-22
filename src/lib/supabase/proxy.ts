import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseEnv } from "./env";

// Halaman yang boleh dibuka tanpa login.
const HALAMAN_PUBLIK = ["/masuk", "/daftar"];
// Awalan alamat untuk proses autentikasi (klik tautan konfirmasi email, dll).
const AWALAN_AUTH = "/auth";

// Dipanggil oleh src/proxy.ts pada SETIAP permintaan halaman. Tugasnya:
//  1. Menyegarkan sesi login agar tidak kedaluwarsa diam-diam.
//  2. Mengarahkan pengunjung yang belum login ke /masuk.
//  3. Mengarahkan pengguna yang sudah login menjauh dari /masuk dan /daftar.
//
// Ini hanya "satpam di pintu depan" supaya pengalaman pengguna mulus.
// Pemeriksaan yang sesungguhnya tetap dilakukan lagi di halaman (lihat
// src/lib/rumah-tangga.ts), karena proxy bukan satu-satunya lapisan keamanan.
export async function updateSession(request: NextRequest) {
  const { url, anonKey } = getSupabaseEnv();

  let response = NextResponse.next({ request });

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value),
        );
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
        // Mencegah cookie login tersimpan di cache perantara.
        Object.entries(headers).forEach(([key, value]) =>
          response.headers.set(key, value),
        );
      },
    },
  });

  // getUser() menanyakan langsung ke Supabase apakah login ini sah.
  // (Lebih aman daripada hanya membaca cookie.)
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const path = request.nextUrl.pathname;
  const sedangDiAuth =
    path === AWALAN_AUTH || path.startsWith(`${AWALAN_AUTH}/`);
  const halamanPublik = HALAMAN_PUBLIK.includes(path) || sedangDiAuth;

  let tujuan: string | null = null;
  if (!user && !halamanPublik) {
    tujuan = "/masuk";
  } else if (user && HALAMAN_PUBLIK.includes(path)) {
    tujuan = "/";
  }

  if (tujuan) {
    const redirect = NextResponse.redirect(new URL(tujuan, request.url));
    // Bawa serta cookie hasil penyegaran sesi agar tidak hilang.
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    response.headers.forEach((value, key) => {
      if (["cache-control", "expires", "pragma"].includes(key)) {
        redirect.headers.set(key, value);
      }
    });
    return redirect;
  }

  return response;
}
