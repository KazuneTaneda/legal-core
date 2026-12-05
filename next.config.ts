import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // PDF解析・Word解析はバンドルせずNodeで実行
  serverExternalPackages: ["pdf-parse", "pdfjs-dist", "mammoth"],
  experimental: { serverActions: { bodySizeLimit: "25mb" } },
};

export default nextConfig;
