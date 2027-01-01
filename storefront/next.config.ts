import path from "node:path";
import type { NextConfig } from "next";

/** The website's own PHP API (backend/public-website). In production the web server can answer /api and /media itself. */
const api = process.env.API_ORIGIN ?? "http://127.0.0.1:8084";

const nextConfig: NextConfig = {
  // scripts/build-live.mjs sets it: a folder that runs without npm install
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  turbopack: {
    root: path.resolve(__dirname),
    rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } },
  },
  rewrites: async () => [
    { source: "/api/:path*", destination: `${api}/api/:path*` },
    { source: "/media/:path*", destination: `${api}/media/:path*` },
  ],
};

export default nextConfig;
