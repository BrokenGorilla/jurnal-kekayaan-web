import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  hapusAturan,
  hapusSumber,
  tambahAturan,
  tambahSumber,
} from "@/app/kotak-masuk/actions";
import FormAksi, { type FieldForm } from "@/components/FormAksi";
import PesanGalat from "@/components/PesanGalat";
import { kelasKartu } from "@/components/gaya";
import {
  MAKS_ALAMAT_SUMBER,
  MAKS_ATURAN,
  MAKS_KATA_KUNCI,
  MAKS_NAMA_SUMBER,
  MAKS_SUMBER,
} from "@/lib/impor";
import { ambilRt, muatKonteks } from "@/lib/rumah-tangga";

export const metadata: Metadata = {
  title: "Aturan dan sumber email | Jurnal Kekayaan",
};

type Aturan = { id: string; kata_kunci: string; kantong_id: string };
type Sumber = { id: string; nama: string; alamat: string };

// Aturan kata kunci (kata di catatan -> kantong) dan sumber email (aplikasi
// atau bank yang emailnya dibaca). Semua anggota rumah tangga boleh mengelola.
export default async function AturSumberDanAturan({
  searchParams,
}: PageProps<"/kotak-masuk/atur">) {
  const { supabase, aktif, galat } = await muatKonteks(
    ambilRt(await searchParams),
  );

  if (galat) {
    return (
      <section className="space-y-4">
        <h1 className="text-2xl font-extrabold">Aturan dan sumber email</h1>
        <PesanGalat>{galat}</PesanGalat>
      </section>
    );
  }
  if (!aktif) redirect("/mulai");

  const [aturanHasil, sumberHasil, kantongHasil] = await Promise.all([
    supabase
      .from("aturan_kata_kunci")
      .select("id, kata_kunci, kantong_id")
      .eq("rumah_tangga_id", aktif.id)
      .order("dibuat_pada", { ascending: true }),
    supabase
      .from("sumber_email")
      .select("id, nama, alamat")
      .eq("rumah_tangga_id", aktif.id)
      .order("dibuat_pada", { ascending: true }),
    supabase
      .from("kantong")
      .select("id, nama")
      .eq("rumah_tangga_id", aktif.id)
      .order("urutan", { ascending: true })
      .order("dibuat_pada", { ascending: true }),
  ]);

  const aturan = (aturanHasil.data ?? []) as Aturan[];
  const sumber = (sumberHasil.data ?? []) as Sumber[];
  const kantong = (kantongHasil.data ?? []) as { id: string; nama: string }[];
  const namaKantong = new Map(kantong.map((k) => [k.id, k.nama]));
  const adaGalat = Boolean(
    aturanHasil.error || sumberHasil.error || kantongHasil.error,
  );

  const isianAturan: FieldForm[] = [
    {
      name: "kata_kunci",
      label: "Kata kunci di catatan",
      placeholder: "Contoh: indomaret",
      maxLength: MAKS_KATA_KUNCI,
      petunjuk: "Huruf besar atau kecil tidak berpengaruh.",
    },
    {
      name: "kantong_id",
      label: "Kantong tujuan",
      tipe: "pilihan",
      opsi: [
        { nilai: "", label: "Pilih kantong..." },
        ...kantong.map((k) => ({ nilai: k.id, label: k.nama })),
      ],
    },
  ];
  const isianSumber: FieldForm[] = [
    {
      name: "nama",
      label: "Nama",
      placeholder: "Contoh: DANA",
      maxLength: MAKS_NAMA_SUMBER,
    },
    {
      name: "alamat",
      label: "Alamat email pengirim atau domainnya",
      placeholder: "Contoh: dana.id",
      maxLength: MAKS_ALAMAT_SUMBER,
      autoCapitalize: "none",
      petunjuk: "Alamat lengkap (no-reply@dana.id) atau domain saja (dana.id).",
    },
  ];

  return (
    <section className="space-y-6">
      <div>
        <Link
          href={`/kotak-masuk?rt=${aktif.id}`}
          className="-ml-2 inline-flex min-h-11 items-center px-2 text-sm font-semibold text-teal-tengah underline"
        >
          ← Kembali ke Kotak masuk
        </Link>
        <h1 className="mt-1 text-2xl font-extrabold">Aturan dan sumber email</h1>
        <p className="mt-1 text-sm text-teks-sekunder">
          Rumah tangga: <span className="font-semibold">{aktif.nama}</span>
        </p>
      </div>

      {adaGalat && (
        <PesanGalat>Sebagian data gagal dimuat. Coba muat ulang halaman.</PesanGalat>
      )}

      <div className="space-y-3">
        <h2 className="text-lg font-bold">
          Aturan kata kunci ({aturan.length}/{MAKS_ATURAN})
        </h2>
        <p className="text-sm text-teks-sekunder">
          Kalau catatan sebuah transaksi memuat kata kunci, kantongnya diusulkan
          otomatis. Bila beberapa cocok, kata kunci yang paling panjang dipakai.
        </p>
        <div className={kelasKartu + " p-5"}>
          <FormAksi
            action={tambahAturan}
            tombol="Tambah aturan"
            hidden={{ rt: aktif.id }}
            fields={isianAturan}
          />
        </div>
        {aturan.map((a) => (
          <details key={a.id} className={kelasKartu}>
            <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3">
              <span className="break-words font-bold">“{a.kata_kunci}”</span>
              <span className="shrink-0 text-sm text-teks-sekunder">
                → {namaKantong.get(a.kantong_id) ?? "kantong"}
              </span>
            </summary>
            <div className="mt-3 border-t border-latar pt-3">
              <FormAksi
                action={hapusAturan}
                tombol="Hapus aturan ini"
                varian="bahaya"
                hidden={{ rt: aktif.id, aturan_id: a.id }}
              />
            </div>
          </details>
        ))}
      </div>

      <div className="space-y-3">
        <h2 className="text-lg font-bold">
          Sumber email ({sumber.length}/{MAKS_SUMBER})
        </h2>
        <p className="text-sm text-teks-sekunder">
          Aplikasi atau bank yang emailnya dibaca saat impor. Hanya pengirim di
          daftar ini yang diproses.
        </p>
        <div className={kelasKartu + " p-5"}>
          <FormAksi
            action={tambahSumber}
            tombol="Tambah sumber"
            hidden={{ rt: aktif.id }}
            fields={isianSumber}
          />
        </div>
        {sumber.map((s) => (
          <details key={s.id} className={kelasKartu}>
            <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3">
              <span className="font-bold">{s.nama}</span>
              <span className="min-w-0 break-all text-sm text-teks-sekunder">
                {s.alamat}
              </span>
            </summary>
            <div className="mt-3 border-t border-latar pt-3">
              <FormAksi
                action={hapusSumber}
                tombol="Hapus sumber ini"
                varian="bahaya"
                hidden={{ rt: aktif.id, sumber_id: s.id }}
              />
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}
