// Header: bar di bagian atas setiap halaman.
// Berisi nama aplikasi dan label kecil "Mode demo" supaya pengguna
// selalu ingat bahwa semua angka di aplikasi ini hanya data karangan.
export default function Header() {
  return (
    <header>
      <div className="mx-auto flex w-full max-w-isi items-center justify-between gap-2 px-4 py-3">
        <span className="text-base font-extrabold text-teal-gelap">
          Jurnal Kekayaan
        </span>
        <span className="rounded-full bg-kuning-pucat px-3 py-1.5 text-xs font-semibold leading-none text-teks-kuning">
          Mode demo: pakai data karangan
        </span>
      </div>
    </header>
  );
}
