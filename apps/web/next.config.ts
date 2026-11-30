import path from "node:path";
import type { NextConfig } from "next";

const API_ORIGIN = (process.env.API_ORIGIN ?? "http://localhost:4000").replace(/\/$/, "");

const nextConfig: NextConfig = {
  // Docker builds set NEXT_OUTPUT=standalone to produce a small self-contained server.
  // Local (Windows) builds keep the default output.
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  // Monorepo: trace dependencies from the repository root.
  outputFileTracingRoot: path.join(import.meta.dirname, "../.."),
  // Note: rewrites are resolved at build time, so API_ORIGIN must be set when building.
  // The browser only talks to the website's own origin. /api/v1/* is forwarded
  // to the WAYORA API, so sign-in cookies stay first-party.
  async rewrites() {
    return [{ source: "/api/v1/:path*", destination: `${API_ORIGIN}/api/v1/:path*` }];
  },
  poweredByHeader: false,
  cacheComponents: true,
  partialPrefetching: true,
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
