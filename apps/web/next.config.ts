import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: [
    "*.ngrok-free.app",
    "*.ngrok.io",
    "110.232.92.134",
    "dev.nayakacloud.com",
  ],
  async rewrites() {
    const apiTarget = process.env.INTERNAL_API_URL ?? "http://127.0.0.1:4000";
    return [
      {
        source: "/api/:path*",
        destination: `${apiTarget}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
