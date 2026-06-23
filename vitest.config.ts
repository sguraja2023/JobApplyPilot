import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: {
    alias: {
      "@automation": fileURLToPath(new URL("./automation", import.meta.url)),
      "@backend": fileURLToPath(new URL("./backend", import.meta.url)),
      "@frontend": fileURLToPath(new URL("./frontend", import.meta.url)),
      "@resume": fileURLToPath(new URL("./resume", import.meta.url))
    }
  },
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.ts"],
    globals: true
  }
});
