import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    globalSetup: ["./vitest.setup.ts"],
    // Test files share one database and some clear whole tables,
    // so they run one after another.
    fileParallelism: false,
  },
});
