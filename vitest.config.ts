import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

export default defineConfig({
  // Vite 8 reads the `@/*` alias from tsconfig.json natively: no vite-tsconfig-paths plugin.
  resolve: {
    tsconfigPaths: true,
    // server modules are unit-tested in plain node, where the marker package would throw
    alias: [{ find: /^server-only$/, replacement: fileURLToPath(new URL("./node_modules/server-only/empty.js", import.meta.url)) }],
  },
  test: {
    // Pure logic and procedures: no DOM. A component test opts in per file with `// @vitest-environment jsdom`.
    environment: "node",
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    // Playwright owns e2e/.
    exclude: ["node_modules/**", "e2e/**", ".next/**"],
  },
});
