import { networkInterfaces } from "node:os";
import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

// Lets a phone on the same network open the dev server at http://<LAN-IP>:3200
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
  // page.dev.tsx and route.dev.ts exist here and not in the build; page.build.tsx is the other way round
  pageExtensions: ["dev.tsx", "dev.ts", "tsx", "ts"],
  // without this, trailingSlash answers every /api call with a redirect first
  skipTrailingSlashRedirect: true,
  // start.bat sets CRM_ONLY: the storefront is storefront/, so the store pages in this folder open the CRM instead
  redirects: async () =>
    process.env.CRM_ONLY
      ? ["/", "/:page(products|product|category|brand)/:rest*"].map((source) => ({
          source,
          destination: "/crm/",
          permanent: false,
        }))
      : [],
  rewrites: async () => [
    { source: "/api/:path*", destination: `${api}/api/:path*` },
    { source: "/media/:path*", destination: `${api}/media/:path*` },
  ],
};

export default function config(phase: string): NextConfig {
  return phase === PHASE_DEVELOPMENT_SERVER
    ? { ...shared, ...development }
    : { ...shared, output: "export", pageExtensions: ["build.tsx", "tsx", "ts"] };
}
