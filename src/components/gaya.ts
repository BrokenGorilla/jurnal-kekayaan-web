// Kumpulan kelas Tailwind yang dipakai di banyak tempat, supaya tampilan
// seragam dan mudah diganti dari satu file.

export const kelasInput =
  "h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-base " +
  "outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-200";

export const kelasKartu = "rounded-2xl border border-slate-200 bg-white p-4";

const dasarTombol =
  "w-full rounded-xl text-base font-semibold disabled:opacity-60 ";

export const kelasTombol = {
  utama: dasarTombol + "h-12 bg-emerald-600 text-white active:bg-emerald-700",
  sekunder:
    dasarTombol +
    "h-12 border border-slate-300 bg-white text-slate-700 active:bg-slate-100",
  bahaya:
    dasarTombol +
    "h-11 border border-red-300 bg-white text-red-700 active:bg-red-50",
};

export const kelasTautanTombol =
  "flex h-12 w-full items-center justify-center rounded-xl border " +
  "border-slate-300 bg-white text-base font-semibold text-slate-700 " +
  "active:bg-slate-100";
