import Link from "next/link";
import { redirect } from "next/navigation";
import FormAksi from "@/components/FormAksi";
import PesanGalat from "@/components/PesanGalat";
import { isianTransaksi } from "@/components/BarisTransaksi";
import {
  kelasKartu,
  kelasPesan,
  kelasTautanTombolDiLatar,
} from "@/components/gaya";
import { tambahTransaksi } from "@/app/transaksi/actions";
import {
  buatEmailSimulasi,
  nilaiAwalDariEmail,
  sudahDitarik,
  tebakKantong,
} from "@/lib/email-simulasi";
import { formatRupiah, formatTanggal } from "@/lib/format";
import { MAKS_TRANSAKSI } from "@/lib/konstanta";
import { ambilRt, muatKonteks } from "@/lib/rumah-tangga";
import { hariIniWib } from "@/lib/waktu";

// Label yang selalu terlihat: email di halaman ini BUKAN email sungguhan.
function LabelSimulasi() {
  return (
    <span className="whitespace-nowrap rounded-full bg-kuning px-2.5 py-1 text-[11px] font-extrabold uppercase leading-none tracking-wide text-teal-gelap">
      Simulasi
    </span>
  );
}

// Tarik email (SIMULASI): enam email karangan dari src/lib/email-simulasi.ts.
// Pengguna memilih satu, formulir catat terisi dari isinya, lalu disimpan
// lewat tambahTransaksi yang sama dengan formulir di Beranda. Tidak ada
// email sungguhan yang dibaca, dan tidak ada tabel atau SQL baru.
export default async function EmailSimulasi({ searchParams }: PageProps<"/email">) {
  const { supabase, aktif, galat } = await muatKonteks(
    ambilRt(await searchParams),
  );

  const judul = (
    <div className="flex items-center justify-between gap-3">
      <h1 className="text-2xl font-extrabold">Tarik email</h1>
      <LabelSimulasi />
    </div>
  );

  if (galat) {
    return (
      <section className="space-y-4">
        {judul}
        <PesanGalat>{galat}</PesanGalat>
      </section>
    );
  }
  if (!aktif) redirect("/mulai");

  // "Hari ini" menurut Jakarta (WIB), bukan jam server (UTC).
  const hariIni = hariIniWib();
  const emails = buatEmailSimulasi(hariIni);
  const tanggalTerlama = emails[emails.length - 1].tanggal;

  const [kantongHasil, transaksiHasil] = await Promise.all([
    supabase
      .from("kantong")
      .select("id, nama")
      .eq("rumah_tangga_id", aktif.id)
      .order("urutan", { ascending: true })
      .order("dibuat_pada", { ascending: true }),
    // Hanya transaksi dalam rentang tanggal email, untuk tanda "sudah ditarik".
    supabase
      .from("transaksi")
      .select("tanggal, jumlah, catatan", { count: "exact" })
      .eq("rumah_tangga_id", aktif.id)
      .gte("tanggal", tanggalTerlama)
      .limit(MAKS_TRANSAKSI),
  ]);

  const kantong = (kantongHasil.data ?? []) as { id: string; nama: string }[];
  const transaksi = (transaksiHasil.data ?? []) as {
    tanggal: string;
    jumlah: number;
    catatan: string | null;
  }[];
  const jumlahTransaksi = transaksiHasil.count ?? transaksi.length;
  const batasTercapai = jumlahTransaksi >= MAKS_TRANSAKSI;

  return (
    <section className="space-y-5">
      {judul}

      <p className={kelasPesan.peringatan}>
        Ini simulasi dengan data karangan. Tarik email sungguhan direncanakan
        pasca-proyek.
      </p>

      {kantongHasil.error || transaksiHasil.error ? (
        <PesanGalat>
          Data gagal dimuat. Pastikan migrasi database terbaru sudah
          dijalankan, lalu muat ulang halaman.
        </PesanGalat>
      ) : kantong.length === 0 ? (
        <div className={kelasKartu + " space-y-3 text-center"}>
          <p className="font-bold">Belum ada kantong</p>
          <p className="text-sm text-teks-sekunder">
            Transaksi harus masuk ke sebuah kantong. Buat kantong dulu di
            Beranda, lalu kembali ke sini.
          </p>
          <Link href={`/?rt=${aktif.id}`} className={kelasTautanTombolDiLatar}>
            Ke Beranda
          </Link>
        </div>
      ) : (
        <>
          <p className="text-sm text-teks-sekunder">
            Enam email contoh di bawah dibuat otomatis, tanggalnya selalu
            baru-baru ini. Pilih satu, periksa isian yang terisi dari email,
            lalu simpan sebagai transaksi. Tebakan kantong hanya saran; Anda
            bebas menggantinya.
          </p>

          {batasTercapai && (
            <p className={kelasPesan.peringatan}>
              Rumah tangga ini sudah mencapai batas {MAKS_TRANSAKSI} transaksi.
              Hapus transaksi lama dulu sebelum menarik email.
            </p>
          )}

          <ul className="space-y-4">
            {emails.map((email) => {
              const ditarik = sudahDitarik(email, transaksi);
              const tebakan = tebakKantong(email, kantong);
              const nilai = nilaiAwalDariEmail(email, tebakan);
              const fields = isianTransaksi(kantong, hariIni).map((f) => ({
                ...f,
                defaultValue: nilai[f.name as keyof typeof nilai],
              }));
              const namaTebakan = kantong.find((k) => k.id === tebakan)?.nama;

              return (
                <li key={email.id} className={kelasKartu + " space-y-3 p-5"}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="break-words font-bold">{email.dari}</p>
                      <p className="break-all text-xs text-teks-sekunder">
                        {email.alamat}
                      </p>
                    </div>
                    <LabelSimulasi />
                  </div>

                  <div>
                    <p className="break-words text-[15px] font-semibold">
                      {email.subjek}
                    </p>
                    <p className="text-xs text-teks-sekunder">
                      {formatTanggal(email.tanggal)}
                    </p>
                  </div>

                  <div className="space-y-1 rounded-tombol bg-latar px-4 py-3 text-sm">
                    {email.isi.map((baris) => (
                      <p key={baris} className="break-words">
                        {baris}
                      </p>
                    ))}
                  </div>

                  {ditarik ? (
                    <p className={kelasPesan.sukses}>
                      Sudah ditarik: {formatRupiah(email.jumlah)} sudah ada di
                      daftar transaksi.
                    </p>
                  ) : batasTercapai ? null : (
                    <details className="group">
                      <summary className="flex min-h-12 cursor-pointer items-center justify-center rounded-tombol bg-teal-gelap px-4 text-base font-semibold text-white">
                        Tarik jadi transaksi
                      </summary>
                      <div className="mt-4 space-y-3">
                        <p className="text-sm text-teks-sekunder">
                          {namaTebakan
                            ? `Saran kantong: ${namaTebakan} (hanya tebakan, boleh diganti).`
                            : "Belum ada saran kantong untuk email ini. Pilih sendiri."}
                        </p>
                        <FormAksi
                          action={tambahTransaksi}
                          tombol="Simpan transaksi"
                          hidden={{ rt: aktif.id }}
                          fields={fields}
                        />
                      </div>
                    </details>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}

      <Link href={`/?rt=${aktif.id}`} className={kelasTautanTombolDiLatar}>
        Kembali ke Beranda
      </Link>
    </section>
  );
}
