import type { NextConfig } from "next";

const config: NextConfig = {
  // Lets the docs import their Markdown as text, as Vitest does by itself.
  webpack: (config: { module: { rules: unknown[] } }) => {
    config.module.rules.push({
      resourceQuery: /^\?raw$/,
      type: "asset/source",
    });
    return config;
  },
  rewrites: () =>
    Promise.resolve([
      { source: "/docs.md", destination: "/docs/raw/introduction" },
      { source: "/docs/:slug([a-z-]+).md", destination: "/docs/raw/:slug" },
    ]),
  headers: () =>
    Promise.resolve([
      {
        source: "/:path*",
        headers: [
          // Approving a machine must not be possible from inside a frame.
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
    ]),
};
export default config;
