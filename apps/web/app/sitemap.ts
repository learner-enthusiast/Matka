import type { MetadataRoute } from "next";
import { docs, pathOf } from "@/content";
import { SITE } from "@/lib/site";

/** The public pages. Everything else needs an account. */
export default function sitemap(): MetadataRoute.Sitemap {
  return ["/", "/downloads", ...docs.map(pathOf)].map((path) => ({
    url: new URL(path, SITE).href,
  }));
}
