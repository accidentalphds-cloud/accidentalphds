import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // names this build, so an app left open can tell when a newer one is live (VERCEL_URL is unique per deployment)
  env: { NEXT_PUBLIC_BUILD: process.env.VERCEL_URL || "local" },
  cacheComponents: true,
  partialPrefetching: true,
  // one address for everyone: www and the old vercel.app address forward to accidentalphds.com
  async redirects() {
    return ["www.accidentalphds.com", "accidentalphds.vercel.app"].map((host) => ({
      source: "/:path*",
      has: [{ type: "host" as const, value: host }],
      destination: "https://accidentalphds.com/:path*",
      permanent: true
    }));
  },
  async headers() {
    return [
      {
        // the app's service worker: always fetch the latest version
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" }
        ]
      }
    ];
  }
};

export default nextConfig;
