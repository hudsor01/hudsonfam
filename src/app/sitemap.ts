import type { MetadataRoute } from "next";
import { getPublishedRecipes } from "@/lib/recipes";
import prisma from "@/lib/prisma";
import { SITE_URL } from "@/lib/site";
import { PUBLIC_PHOTO } from "@/lib/soft-delete";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Static pages
  const staticPages: MetadataRoute.Sitemap = [
    {
      url: SITE_URL,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: `${SITE_URL}/photos`,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 0.8,
    },
    {
      url: `${SITE_URL}/recipes`,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 0.8,
    },
    {
      url: `${SITE_URL}/family-tree`,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 0.8,
    },
    {
      url: `${SITE_URL}/richard-hudson-sr`,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 0.95,
    },
  ];

  // Recipes (published only — drafts are excluded by getPublishedRecipes)
  const recipes = await getPublishedRecipes();
  const recipePages: MetadataRoute.Sitemap = recipes.map((recipe) => ({
    url: `${SITE_URL}/recipes/${recipe.slug}`,
    lastModified: new Date(recipe.frontmatter.dateAdded),
    changeFrequency: "monthly" as const,
    priority: 0.6,
  }));

  // Photo collections (kind:"album"). D-01/D-02: albums are indexable, but only
  // those with at least one published, non-trashed photo are listed (/photos
  // itself lists every album per D-15; trashed photos are hidden per D-06).
  let albumPages: MetadataRoute.Sitemap = [];
  try {
    const collections = await prisma.collection.findMany({
      where: { kind: "album", photos: { some: { photo: PUBLIC_PHOTO } } },
      select: { slug: true, createdAt: true },
    });
    albumPages = collections.map((collection) => ({
      url: `${SITE_URL}/photos/${collection.slug}`,
      lastModified: collection.createdAt,
      changeFrequency: "monthly" as const,
      priority: 0.6,
    }));
  } catch {
    // DB not available during build — skip albums
  }

  return [...staticPages, ...recipePages, ...albumPages];
}
