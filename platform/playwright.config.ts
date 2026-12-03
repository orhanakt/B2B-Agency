import { defineConfig, devices } from "@playwright/test";
import { testDatabaseUrl } from "./tests/test-db";

/**
 * End-to-end tests (run with `npm run test:e2e`). They start a production build on port 3100
 * against the separate test database, behind a local HTTPS proxy on port 3443 (like production,
 * NFR-4). n8n is deliberately pointed at a closed port, so the suite also shows that an AI
 * outage does not affect login, review or delivery (NFR-16).
 */
const PORT = 3100;
const HTTPS_PORT = 3443;
export const BASE_URL = `https://localhost:${HTTPS_PORT}`;

export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  fullyParallel: false,
  workers: 2,
  retries: 0,
  timeout: 60_000,
  reporter: [["list"], ["html", { outputFolder: "test-results/e2e-report", open: "never" }]],
  use: { baseURL: BASE_URL, ignoreHTTPSErrors: true, trace: "retain-on-failure", locale: "tr-TR" },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
    { name: "edge", use: { ...devices["Desktop Edge"], channel: "msedge" } },
    { name: "mobile-chrome", use: { ...devices["Pixel 7"] } },
    { name: "mobile-safari", use: { ...devices["iPhone 14"] } },
  ],
  webServer: [
    {
      command: `npx next start -p ${PORT}`,
      url: `http://localhost:${PORT}/login`,
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        DATABASE_URL: testDatabaseUrl(),
        APP_URL: BASE_URL,
        N8N_WEBHOOK_URL: "http://127.0.0.1:9/webhook/draft",
      },
    },
    {
      command: `node tests/e2e/https-proxy.mjs ${HTTPS_PORT} ${PORT}`,
      url: `${BASE_URL}/login`,
      ignoreHTTPSErrors: true,
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
});
