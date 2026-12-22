import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  buangBaris,
  isiContohKotakMasuk,
  kategorikanBaris,
  koreksiBaris,
  terapkanAturan,
} from "@/app/kotak-masuk/actions";
import FormAksi, { type FieldForm } from "@/components/FormAksi";
import ImporGoogle from "@/components/ImporGoogle";
import PesanGalat from "@/components/PesanGalat";
import { kelasKartu, kelasTautanTombolDiLatar } from "@/components/gaya";
import { formatRupiah, formatTanggalHari } from "@/lib/format";
import { cocokkanKantong, sarankanKataKunci } from "@/lib/impor";
import { MAKS_CATATAN, TANGGAL_PALING_AWAL } from "@/lib/konstanta";
import { ambilRt, muatKonteks } from "@/lib/rumah-tangga";
import { hariIniWib } from "@/lib/waktu";

export const metadata: Metadata = { title: "Kotak masuk | Jurnal Kekayaan" };

type Masuk = {
  id: string;
  jumlah: number;
  tanggal: string;
  catatan: string | null;
  sumber: string | null;
};

// Kotak masuk: transaksi hasil impor yang belum punya kantong. Semua anggota
// rumah tangga bisa melihat dan mengelolanya. Setelah dikategorikan, barisnya
// pindah menjadi transaksi biasa (dibuat oleh fungsi database kategorikan_masuk).
export default async function KotakMasuk({
  searchParams,
}: PageProps<"/kotak-masuk">) {
  const { supabase, aktif, galat } = await muatKonteks(
    ambilRt(await searchParams),
  );

  if (galat) {
    return (
      <section className="space-y-4">
        <h1 className="text-2xl font-extrabold">Kotak masuk</h1>
        <PesanGalat>{galat}</PesanGalat>
      </section>
    );
  }
  if (!aktif) redirect("/mulai");

  const hariIni = hariIniWib();

  const [masukHasil, kantongHasil, aturanHasil] = await Promise.all([
    supabase
      .from("transaksi_masuk")
      .select("id, jumlah, tanggal, catatan, sumber")
      .eq("rumah_tangga_id", aktif.id)
      .order("tanggal", { ascending: false })
      .order("dibuat_pada", { ascending: false }),
    supabase
      .from("kantong")
      .select("id, nama")
      .eq("rumah_tangga_id", aktif.id)
      .order("urutan", { ascending: true })
      .order("dibuat_pada", { ascending: true }),
    supabase
      .from("aturan_kata_kunci")
      .select("kata_kunci, kantong_id")
      .eq("rumah_tangga_id", aktif.id)
      .order("dibuat_pada", { ascending: true }),
  ]);

  const masuk = (masukHasil.data ?? []) as Masuk[];
  const kantong = (kantongHasil.data ?? []) as { id: string; nama: string }[];
  const aturan = (aturanHasil.data ?? []) as {
    kata_kunci: string;
    kantong_id: string;
  }[];
  const adaGalat = Boolean(masukHasil.error || kantongHasil.error);
  const namaKantong = new Map(kantong.map((k) => [k.id, k.nama]));
  const adaCocok = masuk.some((m) => cocokkanKantong(m.catatan, aturan));

  return (
    <section className="space-y-6">
      <div>
        <Link
          href={`/?rt=${aktif.id}`}
          className="-ml-2 inline-flex min-h-11 items-center px-2 text-sm font-semibold text-teal-tengah underline"
        >
          ← Kembali ke Beranda
        </Link>
        <h1 className="mt-1 text-2xl font-extrabold">Kotak masuk</h1>
        <p className="mt-1 text-sm text-teks-sekunder">
          Transaksi dari email yang belum punya kantong. Rumah tangga:{" "}
          <span className="font-semibold">{aktif.nama}</span>
        </p>
      </div>

      {adaGalat && (
        <PesanGalat>Kotak masuk gagal dimuat. Coba muat ulang halaman.</PesanGalat>
      )}

      {!adaGalat && kantong.length === 0 && (
        <PesanGalat>
          Belum ada kantong untuk menampung transaksi. Buat dulu di Kelola kantong.
        </PesanGalat>
      )}

      {!adaGalat && kantong.length > 0 && (
        <ImporGoogle rt={aktif.id} hariIni={hariIni} kantong={kantong} />
      )}

      {!adaGalat && masuk.length === 0 && (
        <div className={kelasKartu + " space-y-3"}>
          <p className="font-semibold">Kotak masuk kosong.</p>
          <p className="text-sm text-teks-sekunder">
            Transaksi hasil impor yang belum punya kantong muncul di sini. Untuk
            mencoba tanpa data asli, isi 4 transaksi contoh (karangan).
          </p>
          <FormAksi
            action={isiContohKotakMasuk}
            tombol="Isi contoh kotak masuk"
            hidden={{ rt: aktif.id }}
          />
        </div>
      )}

      {masuk.length > 0 && aturan.length > 0 && adaCocok && (
        <div className={kelasKartu + " space-y-3"}>
          <p className="text-sm text-teks-sekunder">
            Ada transaksi yang cocok dengan aturan kata kunci. Satu ketukan
            memasukkan semuanya ke kantong yang sesuai.
          </p>
          <FormAksi
            action={terapkanAturan}
            tombol="Terapkan aturan kata kunci"
            hidden={{ rt: aktif.id }}
          />
        </div>
      )}

      {masuk.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-lg font-bold">{masuk.length} menunggu</h2>
          {masuk.map((m) => {
            const usulan = cocokkanKantong(m.catatan, aturan);
            const usulKata = usulan ? "" : sarankanKataKunci(m.catatan);
            const isianKategori: FieldForm[] = [
              {
                name: "kantong_id",
                label: "Masukkan ke kantong",
                tipe: "pilihan",
                opsi: [
                  ...(usulan ? [] : [{ nilai: "", label: "Pilih kantong..." }]),
                  ...kantong.map((k) => ({ nilai: k.id, label: k.nama })),
                ],
                defaultValue: usulan ?? undefined,
                petunjuk: usulan
                  ? `Usulan dari aturan kata kunci: ${namaKantong.get(usulan) ?? "kantong"}.`
                  : undefined,
              },
              {
                name: "kata_kunci",
                label: "Ingat kata kunci (boleh dikosongkan)",
                wajib: false,
                maxLength: 40,
                defaultValue: usulKata,
                petunjuk:
                  "Transaksi berikutnya yang memuat kata ini akan diusulkan ke kantong yang sama.",
              },
            ];
            const isianKoreksi: FieldForm[] = [
              {
                name: "jumlah",
                label: "Jumlah (Rupiah)",
                tipe: "angka",
                maxLength: 16,
                defaultValue: String(m.jumlah),
              },
              {
                name: "catatan",
                label: "Catatan (boleh dikosongkan)",
                maxLength: MAKS_CATATAN,
                wajib: false,
                defaultValue: m.catatan ?? undefined,
              },
              {
                name: "tanggal",
                label: "Tanggal",
                tipe: "tanggal",
                tanggalMin: TANGGAL_PALING_AWAL,
                tanggalMaks: hariIni,
                defaultValue: m.tanggal,
              },
            ];
            return (
              <details key={m.id} className={kelasKartu}>
                <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3">
                  <span className="min-w-0">
                    <span className="block break-words font-bold">
                      {m.catatan ?? "Tanpa catatan"}
                    </span>
                    <span className="block text-xs text-teks-sekunder">
                      {formatTanggalHari(m.tanggal)}
                      {m.sumber ? ` · ${m.sumber}` : ""}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block font-bold">{formatRupiah(m.jumlah)}</span>
                    <u className="text-xs font-semibold text-teal-tengah">
                      {usulan ? "Usulan siap" : "Kategorikan"}
                    </u>
                  </span>
                </summary>

                <div className="mt-4 space-y-4 border-t border-latar pt-4">
                  <FormAksi
                    action={kategorikanBaris}
                    tombol="Masukkan ke kantong"
                    hidden={{ rt: aktif.id, masuk_id: m.id }}
                    fields={isianKategori}
                  />
                  <details className="rounded-tombol bg-latar p-3">
                    <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-tinta">
                      Koreksi jumlah, tanggal, atau catatan
                    </summary>
                    <div className="mt-3">
                      <FormAksi
                        action={koreksiBaris}
                        tombol="Simpan koreksi"
                        varian="sekunderDiLatar"
                        hidden={{ rt: aktif.id, masuk_id: m.id }}
                        fields={isianKoreksi}
                      />
                    </div>
                  </details>
                  <details className="rounded-tombol bg-coral-pucat p-3">
                    <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-teks-coral">
                      Buang dari kotak masuk
                    </summary>
                    <div className="mt-3 space-y-3">
                      <p className="text-sm text-tinta">
                        Baris ini dibuang dan tidak dihitung sebagai pengeluaran.
                        Tidak bisa dikembalikan. Yakin?
                      </p>
                      <FormAksi
                        action={buangBaris}
                        tombol="Ya, buang"
                        varian="bahaya"
                        hidden={{ rt: aktif.id, masuk_id: m.id }}
                      />
                    </div>
                  </details>
                </div>
              </details>
            );
          })}
        </div>
      )}

      <Link
        href={`/kotak-masuk/atur?rt=${aktif.id}`}
        className={kelasTautanTombolDiLatar}
      >
        Aturan dan sumber email
      </Link>
    </section>
  );
}
