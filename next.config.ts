import type { NextConfig } from "next";

// Cache Components is off on purpose: almost every page here is per-user and
// session-dependent, so the simpler request-time model is easier for the team.
// See node_modules/next/dist/docs/01-app/02-guides/caching-without-cache-components.md
const nextConfig: NextConfig = {
  // FR-34: pdfkit reads its font data from disk at runtime, so it must not be bundled.
  serverExternalPackages: ["pdfkit"],
  experimental: {
    serverActions: {
      // FR-8: up to 5 reference files of 10 MB each per brief save, plus form overhead.
      bodySizeLimit: "52mb",
    },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
