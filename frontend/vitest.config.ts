import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
      "server-only": path.resolve(import.meta.dirname, "src/test/server-only-stub.ts"),
    },
  },
  // component tests start with the line: // @vitest-environment jsdom
  test: { include: ["tests/**/*.test.{ts,tsx}", "src/**/*.test.ts"] },
});
