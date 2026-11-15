import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: process.env.NEXT_STANDALONE === "true" ? "standalone" : undefined,
  reactStrictMode: true,
  async redirects() {
    return [{ source: "/admin/login", destination: "/login", permanent: false }];
  },
  experimental: {
    cpus: 1,
  },
};

export default nextConfig;
