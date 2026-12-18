// Header: bar di bagian atas setiap halaman.
// Berisi nama aplikasi dan label kecil "Mode demo" supaya pengguna
// selalu ingat bahwa semua angka di aplikasi ini hanya data karangan.
export default function Header() {
  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex w-full max-w-md items-center justify-between gap-2 px-4 py-3">
        <span className="text-base font-semibold text-emerald-700">
          Jurnal Kekayaan
        </span>
        <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-medium leading-none text-amber-800">
          Mode demo: pakai data karangan
        </span>
      </div>
    </header>
  );
}
