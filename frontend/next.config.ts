import { networkInterfaces } from "node:os";
import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

// Lets a phone on the same network open the dev server at http://<LAN-IP>:3030
const lanAddresses = Object.values(networkInterfaces())
  .flatMap((addresses) => addresses ?? [])
  .filter((address) => address.family === "IPv4" && !address.internal)
  .map((address) => address.address);

const shared: NextConfig = {
  trailingSlash: true,
  poweredByHeader: false,
  // the store and the CRM have their own root layouts, so the 404 page needs its own document
  experimental: { globalNotFound: true },
  turbopack: { rules: { "*.css": { loaders: ["@tailwindcss/turbopack"] } } },
};

// `next dev` only. On the server, Apache does this with .htaccess (backend.md §3).
const api = process.env.API_ORIGIN ?? "http://127.0.0.1:8080";
const development: NextConfig = {
  allowedDevOrigins: lanAddresses,
  // its badge would cover "Log out"; errors are still shown
  devIndicators: false,
  // page.dev.tsx is a page here and doesn't exist in the build
  pageExtensions: ["dev.tsx", "tsx", "ts"],
  // without this, trailingSlash answers every /api call with a redirect first
  skipTrailingSlashRedirect: true,
  rewrites: async () => [
    { source: "/api/:path*", destination: `${api}/api/:path*` },
    { source: "/media/:path*", destination: `${api}/media/:path*` },
    // one built page shows every product; on the server page.php fills it in
    { source: "/:kind(product|category|brand)/:slug", destination: "/:kind" },
  ],
};

export default function config(phase: string): NextConfig {
  return phase === PHASE_DEVELOPMENT_SERVER ? { ...shared, ...development } : { ...shared, output: "export" };
}
