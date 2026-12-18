import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";
import { PESAN_ENV_KOSONG } from "@/lib/supabase/env";

// File "proxy" (dulu bernama "middleware") di Next.js adalah kode yang
// berjalan SEBELUM halaman ditampilkan. Kita pakai untuk menjaga login.
export async function proxy(request: NextRequest) {
  try {
    return await updateSession(request);
  } catch (error) {
    if (error instanceof Error && error.message === PESAN_ENV_KOSONG) {
      return new NextResponse(PESAN_ENV_KOSONG, {
        status: 500,
        headers: { "content-type": "text/plain; charset=utf-8" },
      });
    }
    throw error;
  }
}

export const config = {
  // Jalankan untuk semua alamat KECUALI file statis (gambar, ikon, file Next.js).
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
