import type { MetadataRoute } from "next";
import {
  ACTIVITY_PATH,
  AGENTS_PATH,
  DEVICES_PATH,
  SESSIONS_PATH,
} from "@matka/protocol";
import { DASHBOARD_PATH, SITE } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      // They only show something to those who are signed in.
      disallow: [
        ...[SESSIONS_PATH, ACTIVITY_PATH, AGENTS_PATH, DEVICES_PATH],
        ...[DASHBOARD_PATH, "/device/", "/sign-in", "/sign-up"],
      ],
    },
    sitemap: `${SITE}/sitemap.xml`,
  };
}
