import type { NextConfig } from "next";

// Cache Components is left off on purpose: every page here depends on the
// signed-in user and live slot counts, so there is nothing to prerender.
const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  poweredByHeader: false,
};

export default nextConfig;
