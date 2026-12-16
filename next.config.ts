import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // HR document uploads go through a server action: files up to 10 MB, plus room for the form fields.
  // The proxy (src/proxy.ts) buffers request bodies too, so its limit must match.
  experimental: {
    serverActions: { bodySizeLimit: "11mb" },
    proxyClientMaxBodySize: "11mb",
  },
  // Text extraction libraries load their own workers/files at runtime; don't bundle them.
  serverExternalPackages: ["pdf-parse", "mammoth"],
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
