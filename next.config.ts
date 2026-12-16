import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**",
      },
    ],
  },
  async redirects() {
    // 旧アドレスは新アドレスへ転送する。パスキーの関連オリジン設定（/.well-known/）だけは旧アドレスで返す。
    return [
      {
        source: "/",
        has: [{ type: "host", value: "fanza-nine.vercel.app" }],
        destination: "https://yorulab-navi.vercel.app/",
        permanent: true,
      },
      {
        source: "/:path((?!\\.well-known/).*)",
        has: [{ type: "host", value: "fanza-nine.vercel.app" }],
        destination: "https://yorulab-navi.vercel.app/:path",
        permanent: true,
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
};

export default nextConfig;
