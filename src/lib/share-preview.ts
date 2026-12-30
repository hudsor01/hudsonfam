import type { Metadata } from "next";
import { SITE_URL } from "@/lib/site";

// What a shared link shows in a message: a picture, a title and a line of text.
// The cards are drawn by scripts/share-cards.mjs.
const CARDS = {
  home: "The Hudson Family",
  recipes: "Grandma Hudson's Recipes",
  photos: "Hudson family photos",
  tree: "Hudson Family Tree",
} as const;

type ShareImage = { url: string; alt: string; width?: number; height?: number };

interface SharePreview {
  title: string;
  description: string;
  path: string;
  /** One of the site's cards, or a published photo. */
  image: keyof typeof CARDS | { photoId: string; alt: string };
  type?: "website" | "article" | "profile";
}

/**
 * A page that sets its own `openGraph` loses everything the layout set there,
 * so each public page gets its whole preview from here.
 */
export function sharePreview({
  title,
  description,
  path,
  image,
  type = "website",
}: SharePreview): Pick<Metadata, "openGraph" | "twitter"> {
  const picture: ShareImage =
    typeof image === "string"
      ? { url: `${SITE_URL}/share/${image}.png`, alt: CARDS[image], width: 1200, height: 630 }
      : { url: `${SITE_URL}/api/images/${image.photoId}?size=medium`, alt: image.alt };

  return {
    openGraph: {
      type,
      locale: "en_US",
      siteName: "The Hudson Family",
      url: `${SITE_URL}${path}`,
      title,
      description,
      images: [picture],
    },
    twitter: { card: "summary_large_image", title, description, images: [picture] },
  };
}
