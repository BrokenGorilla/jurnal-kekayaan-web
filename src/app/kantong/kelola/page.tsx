import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  hapusKantong,
  pakaiContohKantong,
  tambahKantong,
  ubahKantong,
} from "@/app/kantong/actions";
import FormAksi, { type FieldForm } from "@/components/FormAksi";
import PesanGalat from "@/components/PesanGalat";
import IkonKantong from "@/components/IkonKantong";
import { kelasKartu, kelasPesan } from "@/components/gaya";
import { formatRupiah } from "@/lib/format";
import { MAKS_NAMA } from "@/lib/konstanta";
import { PERINGATAN_HAPUS_KANTONG } from "@/lib/pribadi";
import { ambilRt, muatKonteks } from "@/lib/rumah-tangga";

export const metadata: Metadata = { title: "Kelola kantong | Jurnal Kekayaan" };

type Kantong = {
  id: string;
  nama: string;
  limit_bulanan: number;
  variabel: boolean;
};

// Isian formulir kantong (sama untuk tambah dan ubah).
function isianKantong(k?: Kantong): FieldForm[] {
  return [
    {
      name: "nama",
      label: "Nama kantong",
      placeholder: "Contoh: Pendidikan anak",
      maxLength: MAKS_NAMA,
      defaultValue: k?.nama,
    },
    {
      name: "limit_bulanan",
      label: "Limit bulanan (Rupiah)",
      tipe: "angka",
      placeholder: "Contoh: 500000",
      petunjuk: "Angka bulat saja, tanpa koma.",
      maxLength: 16,
      defaultValue: k ? String(k.limit_bulanan) : undefined,
    },
    {
      name: "variabel",
      label: "Kantong variabel",
      tipe: "centang",
      petunjuk:
        "Untuk pengeluaran yang naik-turun tiap hari (makan, transportasi, hiburan). Limit harian dan mingguan dihitung otomatis dari limit bulanan.",
      defaultChecked: k?.variabel ?? false,
    },
  ];
}

export default async function KelolaKantong({
  searchParams,
}: PageProps<"/kantong/kelola">) {
  const { supabase, aktif, galat } = await muatKonteks(
    ambilRt(await searchParams),
  );

  if (galat) {
    return (
      <section className="space-y-4">
        <h1 className="text-2xl font-extrabold">Kelola kantong</h1>
        <PesanGalat>{galat}</PesanGalat>
      </section>
    );
  }
  if (!aktif) redirect("/mulai");

  const { data, error } = await supabase
    .from("kantong")
    .select("id, nama, limit_bulanan, variabel")
    .eq("rumah_tangga_id", aktif.id)
    .order("urutan", { ascending: true })
    .order("dibuat_pada", { ascending: true });
  const kantong = (data ?? []) as Kantong[];

  // Berapa transaksi di tiap kantong? Dipakai untuk peringatan sebelum menghapus,
  // karena menghapus kantong IKUT MENGHAPUS transaksinya. Satu rumah tangga
  // paling banyak punya 1.000 transaksi (batas di database), sama dengan batas
  // baris bawaan Supabase, jadi daftar ini tidak terpotong.
  const { data: dataTransaksi, error: galatTransaksi } = await supabase
    .from("transaksi")
    .select("kantong_id")
    .eq("rumah_tangga_id", aktif.id);
  const jumlahTransaksi = new Map<string, number>();
  for (const t of (dataTransaksi ?? []) as { kantong_id: string }[]) {
    jumlahTransaksi.set(t.kantong_id, (jumlahTransaksi.get(t.kantong_id) ?? 0) + 1);
  }

  return (
    <section className="space-y-6">
      <div>
        <Link
          href={`/kantong?rt=${aktif.id}`}
          className="-ml-2 inline-flex min-h-11 items-center px-2 text-sm font-semibold text-teal-tengah underline"
        >
          ← Kembali ke Kantong
        </Link>
        <h1 className="mt-1 text-2xl font-extrabold">Kelola kantong</h1>
        <p className="mt-1 text-sm text-teks-sekunder">
          Rumah tangga: <span className="font-semibold">{aktif.nama}</span>
        </p>
      </div>

      {error && (
        <PesanGalat>Daftar kantong gagal dimuat. Coba muat ulang halaman.</PesanGalat>
      )}

      {!error && kantong.length === 0 && (
        <div className={kelasKartu + " space-y-3"}>
          <p className="text-sm text-teks-sekunder">
            Belum ada kantong. Pakai 9 kantong contoh (gaji UMP Jakarta
            Rp5.730.000), atau tambah sendiri di bawah.
          </p>
          <FormAksi
            action={pakaiContohKantong}
            tombol="Pakai contoh kantong"
            hidden={{ rt: aktif.id }}
          />
        </div>
      )}

      <div className={kelasKartu + " p-5"}>
        <h2 className="mb-4 text-lg font-bold">Tambah kantong</h2>
        <FormAksi
          action={tambahKantong}
          tombol="Tambah kantong"
          hidden={{ rt: aktif.id }}
          fields={isianKantong()}
        />
      </div>

      {kantong.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-lg font-bold">Kantong Anda</h2>
          <p className="text-sm text-teks-sekunder">
            Ketuk sebuah kantong untuk mengubah atau menghapusnya.
          </p>
          {kantong.map((k) => (
            <details key={k.id} className={kelasKartu}>
              <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3">
                <span className="flex min-w-0 items-center gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-ikon bg-mint text-teal-gelap">
                    <IkonKantong nama={k.nama} />
                  </span>
                  <span className="break-words font-bold">{k.nama}</span>
                </span>
                <span className="shrink-0 text-sm text-teks-sekunder">
                  {formatRupiah(k.limit_bulanan)} ·{" "}
                  <u className="font-semibold text-teal-tengah">Ubah</u>
                </span>
              </summary>

              <div className="mt-4 space-y-4 border-t border-latar pt-4">
                <FormAksi
                  action={ubahKantong}
                  tombol="Simpan perubahan"
                  hidden={{ rt: aktif.id, kantong_id: k.id }}
                  fields={isianKantong(k)}
                />

                <details className="rounded-tombol bg-coral-pucat p-3">
                  <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-teks-coral">
                    Hapus kantong ini
                  </summary>
                  <div className="mt-3 space-y-3">
                    {galatTransaksi ? (
                      <p role="alert" className={kelasPesan.peringatan}>
                        Peringatan: semua transaksi di kantong ini ikut
                        terhapus permanen. (Jumlahnya gagal dimuat.)
                      </p>
                    ) : (jumlahTransaksi.get(k.id) ?? 0) > 0 ? (
                      <p role="alert" className={kelasPesan.peringatan}>
                        Peringatan: kantong ini berisi{" "}
                        {jumlahTransaksi.get(k.id)} transaksi yang terlihat oleh
                        Anda. Semuanya ikut
                        terhapus permanen, dan angka pemakaian di Beranda ikut
                        berkurang.
                      </p>
                    ) : (
                      <p className="text-sm text-teks-sekunder">
                        Kantong ini belum punya transaksi yang terlihat oleh Anda.
                      </p>
                    )}
                    <p className="text-xs text-teks-sekunder">
                      {PERINGATAN_HAPUS_KANTONG}
                    </p>
                    <p className="text-sm text-tinta">
                      Kantong “{k.nama}” akan dihapus dan tidak bisa
                      dikembalikan. Yakin?
                    </p>
                    <FormAksi
                      action={hapusKantong}
                      tombol="Ya, hapus kantong ini"
                      varian="bahaya"
                      hidden={{ rt: aktif.id, kantong_id: k.id }}
                    />
                  </div>
                </details>
              </div>
            </details>
          ))}
        </div>
      )}

    </section>
  );
}
