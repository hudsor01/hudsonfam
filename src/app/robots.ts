import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

// D-04: published photos may appear in Google Images, so /api/images/ is
// allowed (longest match beats Disallow /api/). The SVG placeholder and
// private routes stay excluded.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/api/images/"],
        disallow: ["/dashboard", "/admin", "/api/", "/api/images/placeholder/"],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
