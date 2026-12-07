import type { NextConfig } from "next";

// La CSP (con nonce por petición) se pone en proxy.ts.
const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Solo desarrollo: permite abrir `next dev` desde 127.0.0.1 (como indica el README).
  allowedDevOrigins: ["127.0.0.1"],
  turbopack: { rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } } },
  // Las antiguas vistas de casilleros ahora son el inicio y la pantalla de cobro.
  redirects: async () => [
    { source: "/casilleros", destination: "/", permanent: false },
    { source: "/casilleros/:assetId", destination: "/kiosko/:assetId", permanent: false },
  ],
  headers: async () => [{ source: "/(.*)", headers: securityHeaders }],
  // Face / QR work client-side; keep server bundles lean.
  serverExternalPackages: ["@prisma/client", "prisma"],
};

export default nextConfig;
