// Menulis nama pencatat transaksi dari daftar_pencatat (migrasi 7): hanya
// bagian email sebelum "@", dan hanya untuk anggota rumah tangga yang sama.
// Dipakai Beranda dan Laporan agar tulisannya seragam.

export function buatPenulisPencatat(
  daftar: { id_pengguna: string; nama: string }[],
  idSaya: string,
): (id: string | null) => string {
  const namaPencatat = new Map(daftar.map((p) => [p.id_pengguna, p.nama]));
  return (id) => {
    if (id === null) return "akun yang sudah dihapus";
    const nama = namaPencatat.get(id);
    if (id === idSaya) return `${nama ?? "Anda"} (Anda)`;
    return nama ?? "mantan anggota";
  };
}
