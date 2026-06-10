import { defineConfig } from "vitest/config";
import fs from "node:fs";
import path from "node:path";

/**
 * The API source uses NodeNext-style ".js" extensions on relative imports.
 * Vite/Vitest doesn't rewrite those to ".ts" by default, so this small resolver
 * maps a relative "./foo.js" import to "./foo.ts" when the .ts source exists.
 */
const jsToTs = {
  name: "js-to-ts",
  enforce: "pre" as const,
  resolveId(source: string, importer: string | undefined) {
    if (importer && source.startsWith(".") && source.endsWith(".js")) {
      const candidate = path.resolve(path.dirname(importer), source.replace(/\.js$/, ".ts"));
      if (fs.existsSync(candidate)) return candidate;
    }
    return null;
  },
};

export default defineConfig({
  plugins: [jsToTs],
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    setupFiles: ["./src/__tests__/setup.ts"],
    testTimeout: 30_000,
    hookTimeout: 30_000,
    // Integration tests share a DB/Redis — run files sequentially to avoid races.
    fileParallelism: false,
  },
});
