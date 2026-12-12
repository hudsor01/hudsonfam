import prisma from "@/lib/prisma";
import { FEATURED_SLUG, FEATURED_MAX } from "@/lib/featured";
import type {
  PublicPhoto,
  PublicAlbumCard,
  PublicMemorialPhoto,
} from "@/lib/public-photo";

/**
 * Collection kind constants matching prisma/schema.prisma Collection.kind values.
 * "album"   — user-created photo albums (shown in /photos)
 * "surface" — system collections (memorial, featured) that do NOT gate All-Photos
 */
export const COLLECTION_KIND = {
  ALBUM: "album",
  SURFACE: "surface",
} as const;

const PUBLISHED_PHOTO = { photo: { published: true } } as const;

/**
 * getFeaturedPhotos — Homepage featured grid (published only, ids only; SEC-03).
 * Returns [] when the featured collection row is absent.
 */
export async function getFeaturedPhotos(): Promise<PublicPhoto[]> {
  const collection = await prisma.collection.findUnique({
    where: { slug: FEATURED_SLUG },
    select: {
      photos: {
        where: { photo: { published: true } },
        orderBy: { sortOrder: "asc" },
        take: FEATURED_MAX,
        select: { photo: { select: { id: true } } },
      },
    },
  });

  if (!collection) return [];

  return collection.photos.map((cp) => ({ id: cp.photo.id }));
}

/**
 * getUncollectedPhotos — DASHBOARD ONLY (auth-gated). Returns full Photo rows
 * (album picker needs uploadedById). Public pages use getPublicUncollectedPhotos.
 *
 * A photo is uncollected when it has ZERO memberships in album-kind
 * collections; surface-only photos (memorial, featured) are still returned.
 */
export async function getUncollectedPhotos() {
  return prisma.photo.findMany({
    where: {
      collections: {
        none: {
          collection: {
            kind: COLLECTION_KIND.ALBUM,
          },
        },
      },
    },
    orderBy: {
      createdAt: "desc",
    },
  });
}

/** Public All Photos: published, uncollected, ids only. */
export async function getPublicUncollectedPhotos(): Promise<PublicPhoto[]> {
  return prisma.photo.findMany({
    where: {
      published: true,
      collections: {
        none: { collection: { kind: COLLECTION_KIND.ALBUM } },
      },
    },
    orderBy: { createdAt: "desc" },
    select: { id: true },
  });
}

/**
 * Public album cards. Lists EVERY album (D-15), including those with no
 * published photos. Counts and covers consider published photos only.
 */
export async function getPublicAlbumCards(): Promise<PublicAlbumCard[]> {
  const albums = await prisma.collection.findMany({
    where: { kind: COLLECTION_KIND.ALBUM },
    orderBy: { date: "desc" },
    select: {
      id: true,
      slug: true,
      title: true,
      description: true,
      date: true,
      coverPhoto: { select: { id: true, published: true } },
      photos: {
        where: { photo: { published: true } },
        orderBy: { sortOrder: "asc" },
        take: 1,
        select: { photo: { select: { id: true } } },
      },
      _count: {
        select: { photos: { where: { photo: { published: true } } } },
      },
    },
  });

  return albums.map((a) => ({
    id: a.id,
    slug: a.slug,
    title: a.title,
    description: a.description,
    date: a.date,
    coverPhotoId: a.coverPhoto?.published
      ? a.coverPhoto.id
      : (a.photos[0]?.photo.id ?? null),
    photoCount: a._count.photos,
  }));
}

/** Public album page data: published photos only, ids only. */
export async function getPublicAlbumBySlug(slug: string): Promise<{
  title: string;
  description: string | null;
  kind: string;
  photos: PublicPhoto[];
} | null> {
  const album = await prisma.collection.findUnique({
    where: { slug },
    select: {
      title: true,
      description: true,
      kind: true,
      photos: {
        where: PUBLISHED_PHOTO,
        orderBy: { sortOrder: "asc" },
        select: { photo: { select: { id: true } } },
      },
    },
  });

  if (!album) return null;

  return {
    title: album.title,
    description: album.description,
    kind: album.kind,
    photos: album.photos.map((cp) => ({ id: cp.photo.id })),
  };
}

/** Memorial page photos: published only. */
export async function getPublicMemorialPhotos(): Promise<PublicMemorialPhoto[]> {
  const rows = await prisma.collectionPhoto.findMany({
    where: { collection: { slug: "memorial" }, photo: { published: true } },
    orderBy: { sortOrder: "asc" },
    select: {
      caption: true,
      photo: { select: { id: true, caption: true } },
    },
  });

  return rows.map((cp) => ({
    id: cp.photo.id,
    caption: cp.caption ?? cp.photo.caption ?? null,
  }));
}
