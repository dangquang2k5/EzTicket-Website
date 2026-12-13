import type { NextConfig } from "next";

// Browser requests for the refresh cookie stay on the web origin, including on Vercel.
const proxyTarget = (process.env.API_PROXY_TARGET || process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080")
  .replace(/\/+$/, "");

const nextConfig: NextConfig = {
  output: process.env.NEXT_STANDALONE === "true" ? "standalone" : undefined,
  reactStrictMode: true,
  images: {
    unoptimized: true,
  },
  async redirects() {
    return [{ source: "/admin/login", destination: "/login", permanent: false }];
  },
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${proxyTarget}/api/:path*`,
      },
    ];
  },
  experimental: {
    cpus: 1,
  },
};

export default nextConfig;
