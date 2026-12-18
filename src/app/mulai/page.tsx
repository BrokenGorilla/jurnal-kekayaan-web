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
// Dibuka otomatis untuk pengguna yang belum punya rumah tangga. Sejak
// migrasi 6, satu akun hanya boleh berada di SATU rumah tangga, jadi
// pengguna yang sudah punya hanya melihat penjelasan (bukan formulir).
// Database tetap menolak walau seseorang mengirim formulir secara manual.
export default async function Mulai() {
  const { aktif, galat } = await muatKonteks(undefined);

  if (aktif) {
    return (
      <section className="space-y-6">
        <h1 className="text-2xl font-bold">Anda sudah punya rumah tangga</h1>
        {galat && <PesanGalat>{galat}</PesanGalat>}
        <div className={kelasKartu + " space-y-2"}>
          <p>
            Anda anggota rumah tangga{" "}
            <span className="font-semibold">“{aktif.nama}”</span>. Satu akun
            hanya boleh berada di satu rumah tangga.
          </p>
          <p className="text-sm text-slate-600">
            Kalau ingin pindah, minta pembuat rumah tangga ini mengeluarkan
            Anda lewat halaman “Undang anggota”. Setelah itu Anda bebas
            membuat rumah tangga baru atau bergabung dengan kode undangan.
          </p>
        </div>
        <Link href="/" className={kelasTautanTombol}>
          Kembali ke Beranda
        </Link>
      </section>
    );
  }

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Selamat datang</h1>
        <p className="mt-1 text-sm text-slate-600">
          Anda belum berada di rumah tangga mana pun. Buat yang baru, atau
          gabung dengan kode undangan dari anggota keluarga. Satu akun hanya
          boleh berada di satu rumah tangga.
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

      <form action={keluar}>
        <button type="submit" className={kelasTombol.sekunder}>
          Keluar
        </button>
      </form>
    </section>
  );
}
