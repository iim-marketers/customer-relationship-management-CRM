import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["*.ngrok-free.app", "*.ngrok-free.dev", "*.ngrok.app"],
  async redirects() {
    return [
      // {
      //   source: "/:path*",
      //   has: [{ type: "host", value: "iim-marketers-crm.vercel.app" }],
      //   destination: "https://www.iim-marketers-crm.vercel.app/:path*",
      //   permanent: true,
      // },
      {
        source: "/p/:slug",
        destination: "/p/:slug/dashboard",
        permanent: false,
      },
      { source: "/p/:slug/login", destination: "/sign-in", permanent: true },
      { source: "/login", destination: "/sign-in", permanent: true },
      { source: "/signup", destination: "/sign-up", permanent: true },
      {
        source: "/p/:slug/contacts/:path*",
        destination: "/p/:slug/customers/:path*",
        permanent: true,
      },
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
