import path from "node:path";
import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

const shared: NextConfig = {
  // the photos come in fixed sizes: src/lib/photo.ts
  images: { loader: "custom", loaderFile: "./src/lib/photo.ts" },
  turbopack: {
    root: path.resolve(__dirname),
    rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } },
  },
};

/** `next dev` only. On the server, Apache does this with scripts/live/website.htaccess. */
const api = process.env.API_ORIGIN ?? "http://127.0.0.1:8084";
const development: NextConfig = {
  rewrites: async () => [
    { source: "/api/:path*", destination: `${api}/api/:path*` },
    { source: "/media/:path*", destination: `${api}/media/:path*` },
    { source: "/product/:slug", destination: "/product" },
  ],
};

/** The build is a folder of plain files (out/), so the website needs no Node.js on the server. */
export default function config(phase: string): NextConfig {
  return phase === PHASE_DEVELOPMENT_SERVER ? { ...shared, ...development } : { ...shared, output: "export" };
}
