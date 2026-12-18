import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Pengaturan alat tes unit (hanya dipakai saat `npm test`, bukan saat aplikasi jalan).
export default defineConfig({
  resolve: {
    // Supaya `import ... from "@/lib/..."` di tes sama dengan di aplikasi.
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    include: ["src/**/*.test.ts"],
  },
});
