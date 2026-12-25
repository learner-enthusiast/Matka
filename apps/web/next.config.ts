import type { NextConfig } from "next";

const config: NextConfig = {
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
