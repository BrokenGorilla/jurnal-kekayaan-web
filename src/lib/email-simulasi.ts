// MODE EMAIL SIMULASI: enam email struk/tagihan KARANGAN untuk mencoba alur
// "tarik email lalu catat jadi transaksi" tanpa menyentuh email sungguhan.
//
// Semua di file ini murni (tidak membaca database, tidak memanggil jaringan):
//   - merek, nama, dan isi email semuanya fiktif; alamat memakai example.com
//     (domain yang memang dicadangkan untuk contoh, tidak milik siapa pun);
//   - tanggal dihitung RELATIF terhadap "hari ini" menurut WIB, supaya email
//     contoh selalu tampak baru dan tidak pernah jatuh di masa depan;
//   - tebakan kantong hanya SARAN: pengguna tetap bisa mengganti pilihannya.
//
// Menyimpan transaksinya memakai aksi yang sudah ada (tambahTransaksi di
// src/app/transaksi/actions.ts), jadi semua pemeriksaan dan penjagaan
// database yang sama berlaku. Tidak ada kode tulis baru, SQL, atau migrasi.
//
// Tarik email SUNGGUHAN (Gmail) belum ada; lihat "Rencana pasca-proyek" di
// README.

export type EmailSimulasi = {
  id: string;
  // Nama pengirim (fiktif) dan alamatnya (domain example.com).
  dari: string;
  alamat: string;
  subjek: string;
  // Tanggal email diterima, bentuk "2026-12-19", menurut WIB.
  tanggal: string;
  // Isi email, satu elemen per baris.
  isi: string[];
  // Data yang "terbaca" dari email, dipakai mengisi formulir.
  jumlah: number;
  catatan: string;
  // Kata kunci untuk menebak kantong, urut dari yang paling diutamakan.
  kataKunci: string[];
};

// Tambah (atau kurangi, bila negatif) hari pada tanggal "2026-12-19".
// Dihitung di UTC murni sehingga tidak terpengaruh jam atau zona server;
// pergantian bulan, tahun, dan tahun kabisat ditangani oleh Date.
export function tambahHari(tanggal: string, hari: number): string {
  const [tahun, bulan, tgl] = tanggal.split("-").map(Number);
  const d = new Date(Date.UTC(tahun, bulan - 1, tgl + hari));
  const dua = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${dua(d.getUTCMonth() + 1)}-${dua(d.getUTCDate())}`;
}

// Satu rancangan email: tanggalnya baru dihitung saat daftar dibuat.
type Rancangan = Omit<EmailSimulasi, "tanggal"> & { hariLalu: number };

const RANCANGAN: Rancangan[] = [
  {
    id: "sim-kopi",
    hariLalu: 0,
    dari: "Kedai Kopi Senandika",
    alamat: "struk@kopisenandika.example.com",
    subjek: "Struk pembelian: Kopi susu dan roti bakar",
    isi: [
      "Terima kasih sudah mampir di Kedai Kopi Senandika.",
      "1 x Kopi susu gula aren: Rp25.000",
      "1 x Roti bakar cokelat: Rp13.500",
      "Total dibayar: Rp38.500",
    ],
    jumlah: 38500,
    catatan: "Kopi Senandika",
    kataKunci: ["makan", "jajan"],
  },
  {
    id: "sim-ojek",
    hariLalu: 1,
    dari: "Lintas Antar",
    alamat: "resi@lintasantar.example.com",
    subjek: "Resi perjalanan Anda: Rp27.000",
    isi: [
      "Perjalanan Anda sudah selesai.",
      "Jarak: 8,4 km",
      "Tarif: Rp27.000",
      "Dibayar dengan: dompet digital",
    ],
    jumlah: 27000,
    catatan: "Ojek Lintas Antar",
    kataKunci: ["transportasi"],
  },
  {
    id: "sim-listrik",
    hariLalu: 2,
    dari: "Cahaya Nusa Listrik",
    alamat: "tagihan@cahayanusa.example.com",
    subjek: "Pembelian token listrik berhasil",
    isi: [
      "Pembelian token listrik prabayar Anda berhasil.",
      "Nominal token: Rp200.000",
      "Biaya layanan: Rp0",
      "Total dibayar: Rp200.000",
    ],
    jumlah: 200000,
    catatan: "Token listrik",
    kataKunci: ["listrik"],
  },
  {
    id: "sim-belanja",
    hariLalu: 3,
    dari: "Pasar Mini Segar",
    alamat: "kasir@pasarminisegar.example.com",
    subjek: "Struk belanja mingguan",
    isi: [
      "Terima kasih sudah berbelanja di Pasar Mini Segar.",
      "Sayur, buah, telur, beras, dan lauk (14 barang)",
      "Total belanja: Rp312.750",
    ],
    jumlah: 312750,
    catatan: "Belanja mingguan Pasar Mini Segar",
    kataKunci: ["belanja", "makan"],
  },
  {
    id: "sim-streaming",
    hariLalu: 4,
    dari: "Layar Ria",
    alamat: "langganan@layarria.example.com",
    subjek: "Langganan bulanan Layar Ria diperpanjang",
    isi: [
      "Langganan paket Keluarga Anda diperpanjang otomatis.",
      "Biaya bulan ini: Rp54.000",
      "Perpanjangan berikutnya: bulan depan",
    ],
    jumlah: 54000,
    catatan: "Langganan Layar Ria",
    kataKunci: ["hiburan"],
  },
  {
    id: "sim-apotek",
    hariLalu: 6,
    dari: "Apotek Sehat Sentosa",
    alamat: "struk@apoteksehatsentosa.example.com",
    subjek: "Struk pembelian obat dan vitamin",
    isi: [
      "Terima kasih sudah berbelanja di Apotek Sehat Sentosa.",
      "Vitamin C 500 mg (1 strip): Rp18.500",
      "Obat flu (1 strip): Rp12.000",
      "Multivitamin anak (1 botol): Rp56.000",
      "Total dibayar: Rp86.500",
    ],
    jumlah: 86500,
    catatan: "Apotek Sehat Sentosa",
    kataKunci: ["kesehatan"],
  },
];

// Daftar enam email contoh. `hariIni` = hariIniWib() (tanggal WIB). Urutan:
// yang terbaru lebih dulu.
export function buatEmailSimulasi(hariIni: string): EmailSimulasi[] {
  return RANCANGAN.map(({ hariLalu, ...email }) => ({
    ...email,
    tanggal: tambahHari(hariIni, -hariLalu),
  }));
}

// Menebak kantong dari nama kantong: kata kunci pertama (urut prioritas) yang
// cocok dengan nama kantong mana pun menang. Mengembalikan id kantong, atau
// null bila tidak ada yang cocok. Ini hanya SARAN untuk mengisi pilihan awal.
export function tebakKantong(
  email: Pick<EmailSimulasi, "kataKunci">,
  kantong: { id: string; nama: string }[],
): string | null {
  for (const kata of email.kataKunci) {
    const cocok = kantong.find((k) => k.nama.toLowerCase().includes(kata));
    if (cocok) return cocok.id;
  }
  return null;
}

// Apakah email ini sudah pernah ditarik? Dianggap sudah bila ada transaksi
// dengan tanggal, jumlah, dan catatan yang sama persis dengan isian formulir
// email. (Kantong sengaja tidak dibandingkan: pengguna boleh memilih kantong
// lain. Bila transaksinya kemudian diubah, email tampil "belum ditarik"
// lagi; itu aman, hanya berarti boleh ditarik ulang.)
export function sudahDitarik(
  email: Pick<EmailSimulasi, "tanggal" | "jumlah" | "catatan">,
  transaksi: { tanggal: string; jumlah: number; catatan: string | null }[],
): boolean {
  return transaksi.some(
    (t) =>
      t.tanggal === email.tanggal &&
      t.jumlah === email.jumlah &&
      (t.catatan ?? "") === email.catatan,
  );
}

// Nilai awal formulir "catat pengeluaran" dari sebuah email. `kantongId`
// = hasil tebakKantong ("" bila tidak ada tebakan, supaya pengguna memilih).
export function nilaiAwalDariEmail(
  email: Pick<EmailSimulasi, "tanggal" | "jumlah" | "catatan">,
  kantongId: string | null,
): { kantong_id: string; jumlah: string; catatan: string; tanggal: string } {
  return {
    kantong_id: kantongId ?? "",
    jumlah: String(email.jumlah),
    catatan: email.catatan,
    tanggal: email.tanggal,
  };
}
