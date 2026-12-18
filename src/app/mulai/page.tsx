import type { Metadata } from "next";
import Link from "next/link";
import { keluar } from "@/app/auth/actions";
import { buatRumahTangga, gabungRumahTangga } from "@/app/mulai/actions";
import FormAksi from "@/components/FormAksi";
import PesanGalat from "@/components/PesanGalat";
import { kelasKartu, kelasTautanTombol, kelasTombol } from "@/components/gaya";
import { MAKS_ANGGOTA, MAKS_NAMA } from "@/lib/konstanta";
import { muatKonteks } from "@/lib/rumah-tangga";

export const metadata: Metadata = { title: "Mulai | Jurnal Kekayaan" };

// Halaman pilihan: buat rumah tangga baru ATAU gabung dengan kode undangan.
// Dibuka otomatis untuk pengguna yang belum punya rumah tangga, dan boleh
// dibuka lagi oleh pengguna lama (satu orang boleh ada di beberapa rumah tangga).
export default async function Mulai() {
  const { daftar, galat } = await muatKonteks(undefined);
  const sudahPunya = daftar.length > 0;

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">
          {sudahPunya ? "Tambah rumah tangga" : "Selamat datang"}
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          {sudahPunya
            ? "Satu akun boleh berada di beberapa rumah tangga. Pilih salah satu cara di bawah."
            : "Anda belum berada di rumah tangga mana pun. Buat yang baru, atau gabung dengan kode undangan dari anggota keluarga."}
        </p>
      </div>

      {galat && <PesanGalat>{galat}</PesanGalat>}

      <div className={kelasKartu}>
        <h2 className="text-lg font-semibold">Buat rumah tangga baru</h2>
        <p className="mb-3 mt-1 text-sm text-slate-600">
          Anda menjadi pembuat dan bisa mengundang sampai {MAKS_ANGGOTA - 1}{" "}
          anggota lain (maksimal {MAKS_ANGGOTA} orang).
        </p>
        <FormAksi
          action={buatRumahTangga}
          tombol="Buat rumah tangga"
          fields={[
            {
              name: "nama",
              label: "Nama rumah tangga",
              placeholder: "Contoh: Keluarga Budi",
              maxLength: MAKS_NAMA,
            },
          ]}
        />
      </div>

      <div className={kelasKartu}>
        <h2 className="text-lg font-semibold">Gabung dengan kode undangan</h2>
        <p className="mb-3 mt-1 text-sm text-slate-600">
          Minta kode kepada pembuat rumah tangga. Kode hanya berlaku sekali
          dan 7 hari.
        </p>
        <FormAksi
          action={gabungRumahTangga}
          tombol="Gabung"
          fields={[
            {
              name: "kode",
              label: "Kode undangan",
              placeholder: "XXXX-XXXX-XXXX-XXXX",
              maxLength: 40,
              autoCapitalize: "characters",
            },
          ]}
        />
      </div>

      {sudahPunya && (
        <Link href="/" className={kelasTautanTombol}>
          Kembali ke Beranda
        </Link>
      )}

      {!sudahPunya && (
        <form action={keluar}>
          <button type="submit" className={kelasTombol.sekunder}>
            Keluar
          </button>
        </form>
      )}
    </section>
  );
}
