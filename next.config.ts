import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Allow up to 50MB PDF uploads
  experimental: {
    serverActions: {
      bodySizeLimit: "50mb",
    },
  },
  // Empty turbopack config to silence the warning (pdfjs-dist runs client-side only)
  turbopack: {},
};

export default nextConfig;
