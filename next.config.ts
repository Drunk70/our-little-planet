import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      ],
    }, {
      source: "/api/media/:id",
      headers: [{ key: "Content-Security-Policy", value: "default-src 'none'; sandbox; frame-ancestors 'none'" }],
    }];
  },
  // 原生模块和自带 WASM 的包不做打包，运行时按 Node 原生方式加载
  serverExternalPackages: ["better-sqlite3", "sharp", "heic-convert", "libheif-js"],
  // 部署时可用 NEXT_DIST_DIR=.next-new 先在旁边构建，完成后整体换名上线，
  // 避免构建过程中旧进程的 chunk 被替换掉、线上出现一分钟左右的报错窗口
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
};

export default async function createNextConfig(): Promise<NextConfig> {
  // Instrumentation can be deferred until the first request. Validate while
  // loading the server configuration so an unsafe production process exits.
  if (process.env.NODE_ENV === "production") {
    const { authConfiguration } = await import("./src/lib/auth-config.mjs");
    authConfiguration();
  }
  return nextConfig;
}
