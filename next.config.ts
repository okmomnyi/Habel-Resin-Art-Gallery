import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  serverExternalPackages: ["@aws-sdk/client-s3", "pdfkit", "sharp"],
  outputFileTracingRoot: process.cwd(),
};

export default nextConfig;
