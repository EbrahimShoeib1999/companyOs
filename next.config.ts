import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
  async rewrites() {
    // Fallback proxy: when the app is accessed directly (dev/standalone) the
    // Caddy gateway is not in the path, so /api/v1/* must reach the NestJS
    // service on port 4000. Behind Caddy, XTransformPort routing applies
    // first and this rewrite never fires.
    return [
      {
        source: "/api/v1/:path*",
        destination: "http://127.0.0.1:4000/api/v1/:path*",
      },
    ];
  },
};

export default nextConfig;
