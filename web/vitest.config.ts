import path from "node:path";
import { defineConfig } from "vitest/config";
import tsconfigPaths from "vite-tsconfig-paths";

// Separate from vite.config.ts: the React Router plugin does not run under Vitest.
export default defineConfig({
  plugins: [tsconfigPaths()],
  resolve: {
    alias: {
      "@shared": path.resolve(__dirname, "../shared"),
      zod: path.resolve(__dirname, "node_modules/zod"),
    },
  },
  test: {
    include: ["app/**/*.test.{ts,tsx}", "../shared/**/*.test.ts"],
    environment: "node",
    restoreMocks: true,
  },
  server: { fs: { allow: [path.resolve(__dirname, "..")] } },
});
