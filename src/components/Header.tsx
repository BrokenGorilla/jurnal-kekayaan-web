// Header: bar di bagian atas setiap halaman.
// Berisi nama aplikasi dan label kecil "Mode demo" supaya pengguna
// selalu ingat bahwa semua angka di aplikasi ini hanya data karangan.
// Lebarnya mengikuti pembungkus di layout.tsx (tidak membatasi lebar sendiri).
export default function Header() {
  return (
    <header>
      <div className="flex w-full flex-wrap items-center justify-between gap-x-2 gap-y-1.5 py-3">
        <span className="whitespace-nowrap text-base font-extrabold text-teal-gelap">
          Jurnal Kekayaan
        </span>
        <span className="whitespace-nowrap rounded-full bg-kuning-pucat px-3 py-1.5 text-xs font-semibold leading-none text-teks-kuning">
          Mode demo: pakai data karangan
        </span>
      </div>
    </header>
  );
}
