import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Face / QR work client-side; keep server bundles lean.
  serverExternalPackages: ["@prisma/client", "prisma"],
};

export default nextConfig;
