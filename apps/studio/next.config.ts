import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // A check build can go to its own folder (NEXT_DIST_DIR=.next-check) while the app runs from .next.
  ...(process.env.NEXT_DIST_DIR ? { distDir: process.env.NEXT_DIST_DIR } : {}),
  cacheComponents: true,
  partialPrefetching: true,
  // Workspace package written in TypeScript (the LyricVideo composition and its logic).
  transpilePackages: ["@lyric/video", "@lyric/db"],
  serverExternalPackages: ["better-sqlite3"],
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
