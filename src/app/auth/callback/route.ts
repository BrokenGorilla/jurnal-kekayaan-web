import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Alamat ini dibuka ketika pengguna mengklik tautan konfirmasi di email.
// Supabase menyertakan "code" sekali pakai; kita tukar menjadi sesi login.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");

  if (code) {
    try {
      const supabase = await createClient();
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) return NextResponse.redirect(`${origin}/`);
    } catch {
      // jatuh ke pengalihan galat di bawah
    }
  }

  return NextResponse.redirect(`${origin}/masuk?galat=tautan`);
}
