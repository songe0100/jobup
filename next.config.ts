import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Windows에서 기존 .next 산출물과 새 빌드가 충돌하지 않도록 분리합니다.
  distDir: process.env.NEXT_DIST_DIR || ".next-build",
};

export default nextConfig;
