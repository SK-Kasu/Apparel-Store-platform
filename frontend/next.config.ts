import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      { protocol: "http", hostname: "**" },
      { protocol: "https", hostname: "**" }
    ]
  },
  turbopack: {
    root: path.resolve(process.cwd(), "..")
  }
};

export default nextConfig;
