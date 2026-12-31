import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  test: {
    include: ["tests/**/*.test.ts"],
    // База для тестов живёт в памяти, файлы – в .tmp/: рабочие данные тесты не трогают
    env: { PGLITE_DIR: "memory://", DATABASE_URL: "", STORAGE_DIR: ".tmp/storage-test" },
    hookTimeout: 60_000,
    testTimeout: 30_000,
  },
});
