import type { NextConfig } from "next";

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
        destination: "http://localhost:8080/api/:path*",
      },
    ];
  },
  experimental: {
    cpus: 1,
  },
};

export default nextConfig;
