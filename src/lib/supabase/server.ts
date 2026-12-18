import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getSupabaseEnv } from "./env";

// Membuat "klien Supabase" untuk dipakai di sisi server
// (halaman server dan Server Action). Klien ini membaca & menulis
// cookie login milik pengguna yang sedang membuka aplikasi.
//
// Penting: buat klien BARU untuk setiap permintaan; jangan disimpan global.
export async function createClient() {
  const cookieStore = await cookies();
  const { url, anonKey } = getSupabaseEnv();

  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          // Halaman server (bukan Server Action) tidak boleh menulis cookie.
          // Aman diabaikan: penyegaran sesi sudah ditangani oleh src/proxy.ts.
        }
      },
    },
  });
}
