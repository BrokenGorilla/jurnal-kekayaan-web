import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  batalkanKodeUndangan,
  buatKodeUndangan,
  keluarkanAnggota,
} from "@/app/undang/actions";
import FormAksi from "@/components/FormAksi";
import PesanGalat from "@/components/PesanGalat";
import { kelasKartu } from "@/components/gaya";
import { formatKode, formatTanggalJam } from "@/lib/format";
import { MAKS_ANGGOTA } from "@/lib/konstanta";
import { ambilRt, muatKonteks } from "@/lib/rumah-tangga";

export const metadata: Metadata = { title: "Undang anggota | Jurnal Kekayaan" };

type Kode = { id: string; kode: string; kedaluwarsa_pada: string };
type Anggota = {
  id_pengguna: string;
  surel: string | null;
  peran_anggota: string;
  waktu_gabung: string;
};

// Waktu sekarang, dipisah sebagai fungsi biasa di luar komponen.
function sekarangIso(): string {
  return new Date().toISOString();
}

export default async function Undang({ searchParams }: PageProps<"/undang">) {
  const { supabase, user, aktif, galat } = await muatKonteks(
    ambilRt(await searchParams),
  );

  if (galat) {
    return (
      <section className="space-y-4">
        <h1 className="text-2xl font-bold">Undang anggota</h1>
        <PesanGalat>{galat}</PesanGalat>
      </section>
    );
  }
  if (!aktif) redirect("/mulai");

  const tautanKembali = (
    <Link
      href={`/?rt=${aktif.id}`}
      className="text-sm font-semibold text-emerald-700 underline"
    >
      ← Kembali ke Beranda
    </Link>
  );

  // Hanya pembuat yang boleh melihat/membuat kode. (Database juga menolak
  // yang lain; pengecekan di sini hanya agar pesannya ramah.)
  if (aktif.peran !== "pembuat") {
    return (
      <section className="space-y-4">
        {tautanKembali}
        <h1 className="text-2xl font-bold">Undang anggota</h1>
        <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Hanya pembuat rumah tangga “{aktif.nama}” yang bisa membuat kode
          undangan.
        </p>
      </section>
    );
  }

  const [anggotaHasil, kodeHasil] = await Promise.all([
    // Daftar anggota + email, hanya untuk pembuat (fungsi database menolak yang lain).
    supabase.rpc("daftar_anggota", { p_rumah_tangga_id: aktif.id }),
    supabase
      .from("kode_undangan")
      .select("id, kode, kedaluwarsa_pada")
      .eq("rumah_tangga_id", aktif.id)
      .is("dipakai_pada", null)
      .gt("kedaluwarsa_pada", sekarangIso())
      .order("dibuat_pada", { ascending: false }),
  ]);

  const daftarAnggota = (anggotaHasil.data ?? []) as Anggota[];
  const jumlahAnggota = anggotaHasil.error ? 1 : daftarAnggota.length;
  const penuh = jumlahAnggota >= MAKS_ANGGOTA;
  const kode = (kodeHasil.data ?? []) as Kode[];

  return (
    <section className="space-y-6">
      <div>
        {tautanKembali}
        <h1 className="mt-3 text-2xl font-bold">Undang anggota</h1>
        <p className="mt-1 text-sm text-slate-600">
          Rumah tangga: <span className="font-medium">{aktif.nama}</span> ·{" "}
          {jumlahAnggota} dari {MAKS_ANGGOTA} anggota
        </p>
      </div>

      <div className={kelasKartu + " space-y-3"}>
        <h2 className="text-lg font-semibold">Buat kode undangan</h2>
        <p className="text-sm text-slate-600">
          Setiap kode hanya bisa dipakai <strong>satu kali</strong> dan berlaku{" "}
          <strong>7 hari</strong>. Kirim kode ke orang yang Anda percaya;
          mereka memilih “Gabung dengan kode undangan” setelah masuk.
        </p>
        {penuh ? (
          <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
            Rumah tangga sudah penuh ({MAKS_ANGGOTA} anggota), jadi belum
            bisa membuat kode baru.
          </p>
        ) : (
          <FormAksi
            action={buatKodeUndangan}
            tombol="Buat kode baru"
            hidden={{ rt: aktif.id }}
          />
        )}
      </div>

      <div className="space-y-3">
        <h2 className="text-lg font-semibold">Anggota rumah tangga</h2>
        {anggotaHasil.error && (
          <PesanGalat>Daftar anggota gagal dimuat. Coba muat ulang halaman.</PesanGalat>
        )}
        {daftarAnggota.map((a) => (
          <div key={a.id_pengguna} className={kelasKartu + " space-y-3"}>
            <div>
              <p className="break-all font-medium">{a.surel ?? "(tanpa email)"}</p>
              <p className="text-xs text-slate-500">
                {a.peran_anggota === "pembuat" ? "Pembuat" : "Anggota"} · bergabung{" "}
                {formatTanggalJam(a.waktu_gabung)} WIB
              </p>
            </div>
            {a.id_pengguna !== user.id && (
              <details className="rounded-xl border border-red-200 p-3">
                <summary className="cursor-pointer text-sm font-semibold text-red-700">
                  Keluarkan dari rumah tangga
                </summary>
                <div className="mt-3 space-y-3">
                  <p className="text-sm text-slate-600">
                    Orang ini langsung tidak bisa melihat atau mengubah data
                    rumah tangga “{aktif.nama}”. Yakin?
                  </p>
                  <FormAksi
                    action={keluarkanAnggota}
                    tombol="Ya, keluarkan"
                    varian="bahaya"
                    hidden={{ rt: aktif.id, pengguna_id: a.id_pengguna }}
                  />
                </div>
              </details>
            )}
          </div>
        ))}
      </div>

      <div className="space-y-3">
        <h2 className="text-lg font-semibold">Kode yang masih berlaku</h2>
        {kodeHasil.error && (
          <PesanGalat>Daftar kode gagal dimuat. Coba muat ulang halaman.</PesanGalat>
        )}
        {!kodeHasil.error && kode.length === 0 && (
          <p className="text-sm text-slate-600">
            Belum ada kode yang aktif. Kode yang sudah dipakai atau
            kedaluwarsa tidak ditampilkan lagi.
          </p>
        )}
        {kode.map((k) => (
          <div key={k.id} className={kelasKartu + " space-y-3"}>
            {/* select-all: sekali ketuk, seluruh kode terpilih, tinggal salin. */}
            <p className="select-all break-all font-mono text-xl font-semibold tracking-wider">
              {formatKode(k.kode)}
            </p>
            <p className="text-xs text-slate-500">
              Berlaku sampai {formatTanggalJam(k.kedaluwarsa_pada)} WIB · sekali pakai
            </p>
            <FormAksi
              action={batalkanKodeUndangan}
              tombol="Batalkan kode ini"
              varian="bahaya"
              hidden={{ rt: aktif.id, kode_id: k.id }}
            />
          </div>
        ))}
      </div>
    </section>
  );
}
