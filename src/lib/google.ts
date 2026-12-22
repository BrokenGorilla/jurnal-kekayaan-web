// Sambungan ke Google, SELURUHNYA berjalan di browser (dipakai komponen
// ImporGoogle). Tiga hal saja:
//   1. mintaToken()  : jendela login/izin milik Google -> token sementara.
//   2. pilihSheet()  : jendela Google Picker -> id file yang DIPILIH pengguna.
//   3. bacaTab()     : membaca isi tab "Transaksi" lewat Sheets API.
// Izinnya hanya `drive.file`: aplikasi hanya bisa membuka file yang dipilih
// lewat Picker. Token hanya ada di memori halaman (tidak disimpan di mana pun).
// Ketiga nilai NEXT_PUBLIC_ di bawah MEMANG terlihat di browser; pengamannya
// adalah pembatasan domain dan API di Google Cloud.

import type { NilaiSel } from "@/lib/sheet";

export const SKOP = "https://www.googleapis.com/auth/drive.file";
export const NAMA_TAB = "Transaksi";

export type KonfigGoogle = { clientId: string; apiKey: string; appId: string };

// null = fitur impor Google dimatikan (nilai belum diisi). Di demo publik
// sengaja dibiarkan kosong. Tiap nama harus ditulis utuh agar Next.js
// menyisipkannya saat build.
export function konfigGoogle(): KonfigGoogle | null {
  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_API_KEY;
  const appId = process.env.NEXT_PUBLIC_GOOGLE_APP_ID;
  return clientId && apiKey && appId ? { clientId, apiKey, appId } : null;
}

// Bentuk minimal pustaka Google yang dipakai (tanpa paket tipe tambahan).
type Token = { access_token?: string; error?: string };
type PickerData = { action: string; docs?: { id: string; name: string }[] };
type Builder = {
  addView(v: string): Builder;
  setOAuthToken(t: string): Builder;
  setDeveloperKey(k: string): Builder;
  setAppId(a: string): Builder;
  setOrigin(o: string): Builder;
  setCallback(f: (d: PickerData) => void): Builder;
  build(): { setVisible(v: boolean): void };
};
type JendelaGoogle = {
  google?: {
    accounts?: {
      oauth2: {
        initTokenClient(o: {
          client_id: string;
          scope: string;
          callback: (t: Token) => void;
          error_callback?: (e: { type?: string }) => void;
        }): { requestAccessToken(): void };
      };
    };
    picker?: {
      PickerBuilder: new () => Builder;
      ViewId: { SPREADSHEETS: string };
    };
  };
  gapi?: { load(nama: string, selesai: () => void): void };
};

const jendela = () => window as unknown as JendelaGoogle;

const dimuat = new Map<string, Promise<void>>();
function muatSkrip(src: string): Promise<void> {
  let janji = dimuat.get(src);
  if (!janji) {
    janji = new Promise<void>((selesai, gagal) => {
      const el = document.createElement("script");
      el.src = src;
      el.async = true;
      el.onload = () => selesai();
      el.onerror = () => {
        dimuat.delete(src);
        el.remove();
        gagal(new Error("Pustaka Google gagal dimuat. Periksa koneksi atau pemblokir iklan."));
      };
      document.head.appendChild(el);
    });
    dimuat.set(src, janji);
  }
  return janji;
}

// Panggil saat halaman tampil, supaya jendela login tidak diblokir browser
// karena menunggu skrip setelah tombol ditekan.
export async function siapkanGoogle(): Promise<void> {
  await Promise.all([
    muatSkrip("https://accounts.google.com/gsi/client"),
    muatSkrip("https://apis.google.com/js/api.js"),
  ]);
  await new Promise<void>((selesai) => jendela().gapi!.load("picker", selesai));
}

export function mintaToken(konfig: KonfigGoogle): Promise<string> {
  return new Promise((selesai, gagal) => {
    const oauth = jendela().google?.accounts?.oauth2;
    if (!oauth) return gagal(new Error("Google belum siap. Coba lagi sebentar."));
    oauth
      .initTokenClient({
        client_id: konfig.clientId,
        scope: SKOP,
        callback: (t) =>
          t.access_token
            ? selesai(t.access_token)
            : gagal(new Error("Izin Google tidak diberikan.")),
        error_callback: (e) =>
          gagal(
            new Error(
              e.type === "popup_failed_to_open"
                ? "Jendela Google diblokir browser. Izinkan pop-up untuk situs ini."
                : "Login Google dibatalkan.",
            ),
          ),
      })
      .requestAccessToken();
  });
}

// null = pengguna menutup Picker tanpa memilih.
export function pilihSheet(
  konfig: KonfigGoogle,
  token: string,
): Promise<{ id: string; name: string } | null> {
  return new Promise((selesai, gagal) => {
    const picker = jendela().google?.picker;
    if (!picker) return gagal(new Error("Google Picker belum siap. Coba lagi sebentar."));
    new picker.PickerBuilder()
      .addView(picker.ViewId.SPREADSHEETS)
      .setOAuthToken(token)
      .setDeveloperKey(konfig.apiKey)
      .setAppId(konfig.appId)
      .setOrigin(window.location.origin)
      .setCallback((d) => {
        if (d.action === "picked") selesai(d.docs?.[0] ?? null);
        else if (d.action === "cancel") selesai(null);
      })
      .build()
      .setVisible(true);
  });
}

export async function bacaTab(token: string, idSheet: string): Promise<NilaiSel[][]> {
  const alamat =
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(idSheet)}` +
    `/values/${encodeURIComponent(NAMA_TAB)}` +
    `?valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER`;
  const jawab = await fetch(alamat, { headers: { Authorization: `Bearer ${token}` } });
  if (!jawab.ok) {
    if (jawab.status === 400) {
      throw new Error(`Tab bernama "${NAMA_TAB}" tidak ditemukan di file itu.`);
    }
    if (jawab.status === 403 || jawab.status === 404) {
      throw new Error("Google menolak membaca file itu. Pilih ulang lewat tombol ini.");
    }
    throw new Error(`Gagal membaca Sheet (kode ${jawab.status}).`);
  }
  const isi = (await jawab.json()) as { values?: NilaiSel[][] };
  return isi.values ?? [];
}
