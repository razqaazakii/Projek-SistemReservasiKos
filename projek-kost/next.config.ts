import type { NextConfig } from "next";

const modeDev = process.env.NODE_ENV === "development";

// 'unsafe-inline' diperlukan karena Next.js menyisipkan skrip inline di halaman statis.
// Nonce akan memaksa semua halaman dirender per permintaan.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${modeDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://images.unsplash.com",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  async headers() {
    return [
      { source: "/(.*)", headers: [{ key: "Content-Security-Policy", value: csp }] },
    ];
  },
  output: "standalone",
  /* config options here */
  experimental: {
    agentFeedback: true,
    agentUpgrade: "security",
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // /masuk adalah halaman login lama; disatukan ke /login (parameter redirect ikut terbawa)
  async redirects() {
    return [{ source: "/masuk", destination: "/login", permanent: true }];
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
    ],
  },
};

export default nextConfig;
