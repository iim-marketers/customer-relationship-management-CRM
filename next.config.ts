import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["*.ngrok-free.app", "*.ngrok-free.dev", "*.ngrok.app"],
  async redirects() {
    return [
      { source: "/p/:slug", destination: "/p/:slug/dashboard", permanent: false },
      { source: "/p/:slug/login", destination: "/login", permanent: true },
      { source: "/p/:slug/contacts/:path*", destination: "/p/:slug/customers/:path*", permanent: true },
    ];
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
};

export default nextConfig;
