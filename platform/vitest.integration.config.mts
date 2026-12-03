import { fileURLToPath } from "node:url";
import { config } from "dotenv";
import { defineConfig } from "vitest/config";

// Integration tests run against a separate database ("<dev db>_test") so dev data is never touched.
config({ quiet: true });
const devUrl = process.env.DATABASE_URL;
if (!devUrl) throw new Error("DATABASE_URL is not set (copy .env.example to .env)");
const testUrl = new URL(devUrl);
testUrl.pathname = `${testUrl.pathname.replace(/_test$/, "")}_test`;

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // `server-only` throws outside a React Server Components bundle; the services are safe to import here.
      "server-only": fileURLToPath(new URL("./tests/integration/server-only-stub.ts", import.meta.url)),
    },
  },
  test: {
    include: ["tests/integration/**/*.test.ts"],
    environment: "node",
    globalSetup: ["tests/integration/global-setup.ts"],
    env: { DATABASE_URL: testUrl.toString(), STORAGE_DIR: "storage-test", APP_URL: "http://localhost:3000" },
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 60_000,
  },
});
