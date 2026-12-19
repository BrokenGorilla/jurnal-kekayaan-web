"use client";

// Formulir serbaguna untuk semua aksi (buat rumah tangga, gabung,
// tambah/ubah/hapus kantong dan transaksi, buat kode undangan, dst).
// "use client" = berjalan di browser agar bisa menampilkan pesan galat dan
// status "Memproses..." tanpa memuat ulang halaman.
//
// Halaman server memberi tahu bentuk isiannya lewat `fields` (data biasa),
// dan komponen ini yang menggambarnya.

import { useActionState, useId } from "react";
import type { HasilAksi } from "@/lib/aksi";
import { kelasInput, kelasPesan, kelasTombol } from "@/components/gaya";

export type FieldForm = {
  name: string;
  label: string;
  // "teks" = huruf bebas, "angka" = papan ketik angka, "centang" = kotak
  // centang, "pilihan" = daftar pilihan (lihat `opsi`), "tanggal" = pemilih
  // tanggal bawaan HP/browser.
  tipe?: "teks" | "angka" | "centang" | "pilihan" | "tanggal";
  // Isi daftar untuk tipe "pilihan".
  opsi?: { nilai: string; label: string }[];
  // Wajib diisi? Bawaannya wajib; isi false untuk isian opsional.
  wajib?: boolean;
  // Batas tanggal terkecil/terbesar untuk tipe "tanggal" (bentuk 2026-12-19).
  tanggalMin?: string;
  tanggalMaks?: string;
  placeholder?: string;
  petunjuk?: string;
  maxLength?: number;
  defaultValue?: string;
  defaultChecked?: boolean;
  autoCapitalize?: "none" | "characters";
};

type Props = {
  action: (state: HasilAksi, formData: FormData) => Promise<HasilAksi>;
  tombol: string;
  varian?: keyof typeof kelasTombol;
  // Isian tersembunyi (mis. id rumah tangga), dikirim bersama formulir.
  hidden?: Record<string, string>;
  fields?: FieldForm[];
};

export default function FormAksi({
  action,
  tombol,
  varian = "utama",
  hidden,
  fields = [],
}: Props) {
  const [state, formAction, pending] = useActionState<HasilAksi, FormData>(
    action,
    {},
  );
  const idDasar = useId();

  return (
    <form action={formAction} className="space-y-4">
      {Object.entries(hidden ?? {}).map(([nama, nilai]) => (
        <input key={nama} type="hidden" name={nama} value={nilai} />
      ))}

      {fields.map((f) => {
        const id = `${idDasar}-${f.name}`;

        if (f.tipe === "centang") {
          // Jika ada ketikan tersimpan dari percobaan sebelumnya, pakai itu.
          const tercentang = state.nilai
            ? state.nilai[f.name] === "on"
            : (f.defaultChecked ?? false);
          return (
            <label
              key={f.name}
              htmlFor={id}
              className="flex min-h-11 items-start gap-3 py-1 text-sm"
            >
              <input
                id={id}
                name={f.name}
                type="checkbox"
                defaultChecked={tercentang}
                className="mt-0.5 h-6 w-6 shrink-0 accent-teal-gelap"
              />
              <span>
                <span className="font-semibold text-tinta">{f.label}</span>
                {f.petunjuk && (
                  <span className="block text-xs text-teks-sekunder">
                    {f.petunjuk}
                  </span>
                )}
              </span>
            </label>
          );
        }

        if (f.tipe === "pilihan") {
          return (
            <div key={f.name}>
              <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-tinta">
                {f.label}
              </label>
              <select
                id={id}
                name={f.name}
                required={f.wajib ?? true}
                defaultValue={state.nilai?.[f.name] ?? f.defaultValue ?? ""}
                className={kelasInput}
              >
                {(f.opsi ?? []).map((o) => (
                  <option key={o.nilai} value={o.nilai}>
                    {o.label}
                  </option>
                ))}
              </select>
              {f.petunjuk && (
                <p className="mt-1 text-xs text-teks-sekunder">{f.petunjuk}</p>
              )}
            </div>
          );
        }

        if (f.tipe === "tanggal") {
          return (
            <div key={f.name}>
              <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-tinta">
                {f.label}
              </label>
              <input
                id={id}
                name={f.name}
                type="date"
                min={f.tanggalMin}
                max={f.tanggalMaks}
                required={f.wajib ?? true}
                defaultValue={state.nilai?.[f.name] ?? f.defaultValue}
                className={kelasInput}
              />
              {f.petunjuk && (
                <p className="mt-1 text-xs text-teks-sekunder">{f.petunjuk}</p>
              )}
            </div>
          );
        }

        return (
          <div key={f.name}>
            <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-tinta">
              {f.label}
            </label>
            <input
              id={id}
              name={f.name}
              type="text"
              inputMode={f.tipe === "angka" ? "numeric" : undefined}
              autoComplete="off"
              autoCapitalize={f.autoCapitalize}
              spellCheck={false}
              maxLength={f.maxLength}
              placeholder={f.placeholder}
              required={f.wajib ?? true}
              defaultValue={state.nilai?.[f.name] ?? f.defaultValue}
              className={kelasInput}
            />
            {f.petunjuk && (
              <p className="mt-1 text-xs text-teks-sekunder">{f.petunjuk}</p>
            )}
          </div>
        );
      })}

      {state.galat && (
        <p role="alert" className={kelasPesan.galat}>
          {state.galat}
        </p>
      )}
      {state.sukses && (
        <p role="status" className={kelasPesan.sukses}>
          {state.sukses}
        </p>
      )}

      <button type="submit" disabled={pending} className={kelasTombol[varian]}>
        {pending ? "Memproses..." : tombol}
      </button>
    </form>
  );
}
