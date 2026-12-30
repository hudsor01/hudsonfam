import { cacheLife, cacheTag } from "next/cache";
import prisma from "@/lib/prisma";
import { PUBLIC_PHOTOS_TAG } from "@/lib/cache-tags";
import { FEATURED_SLUG, FEATURED_MAX } from "@/lib/featured";
import { PUBLIC_PHOTO } from "@/lib/soft-delete";
import { yearOf } from "@/lib/family-tree/tree";
import { toPublicPhoto, toStoryPhoto } from "@/lib/public-photo";
import type { PublicPhoto, PublicAlbumCard, StoryRow } from "@/lib/public-photo";
import type { PublicMemory, SharedAbout } from "@/lib/shared-item";

/**
 * Collection kind constants matching prisma/schema.prisma Collection.kind values.
 * "album"   — user-created photo albums (shown in /photos)
 * "surface" — system collections (memorial, featured) that do NOT gate All-Photos
 */
export const COLLECTION_KIND = {
  ALBUM: "album",
  SURFACE: "surface",
} as const;

/** CollectionPhoto filter: the joined photo is published and not in the Trash (D-06). */
const PUBLISHED_PHOTO = { photo: PUBLIC_PHOTO } as const;

/** sortOrder, then id: legacy duplicate positions render in a stable order (DATA-01). */
const BY_SORT_ORDER = [{ sortOrder: "asc" }, { id: "asc" }] as const;

/** What the photo viewer shows. */
const STORY_SELECT = {
  id: true,
  altText: true,
  storyCaption: true,
  storyDate: true,
  storyPlace: true,
  people: { orderBy: { position: "asc" }, select: { personId: true, name: true } },
} as const;

/** Links each person in the photos to their family tree entry, if they still have one. */
async function withStories(rows: StoryRow[]): Promise<PublicPhoto[]> {
  const ids = [...new Set(rows.flatMap((r) => r.people.flatMap((p) => p.personId ?? [])))];
  const found = ids.length
    ? await prisma.familyPerson.findMany({ where: { id: { in: ids } }, select: { id: true } })
    : [];
  const inTree = new Set(found.map((p) => p.id));
  return rows.map((row) => toStoryPhoto(row, inTree));
}

/**
 * getFeaturedPhotos — Homepage featured grid (published, not trashed, ids only; SEC-03).
 * Returns [] when the featured collection row is absent.
 */
export async function getFeaturedPhotos(): Promise<PublicPhoto[]> {
  "use cache: remote";
  cacheTag(PUBLIC_PHOTOS_TAG);
  cacheLife("hours");
  const collection = await prisma.collection.findUnique({
    where: { slug: FEATURED_SLUG },
    select: {
      photos: {
        where: PUBLISHED_PHOTO,
        orderBy: [...BY_SORT_ORDER],
        take: FEATURED_MAX,
        select: { photo: { select: { id: true, altText: true } } },
      },
    },
  });

  if (!collection) return [];

  return collection.photos.map((cp) => toPublicPhoto(cp.photo));
}

/**
 * getUncollectedPhotos — DASHBOARD ONLY (auth-gated). Returns full Photo rows
 * (album picker needs uploadedById). Public pages use getPublicUncollectedPhotos.
 *
 * A photo is uncollected when it has ZERO memberships in album-kind
 * collections; surface-only photos (memorial, featured) are still returned.
 * Trashed and waiting photos are excluded (D-06).
 */
export async function getUncollectedPhotos() {
  return prisma.photo.findMany({
    where: {
      ...PUBLIC_PHOTO,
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

/** Public All Photos: published, not trashed, uncollected, ids only. */
export async function getPublicUncollectedPhotos(): Promise<PublicPhoto[]> {
  "use cache: remote";
  cacheTag(PUBLIC_PHOTOS_TAG);
  cacheLife("hours");
  const rows = await prisma.photo.findMany({
    where: {
      ...PUBLIC_PHOTO,
      collections: {
        none: { collection: { kind: COLLECTION_KIND.ALBUM } },
      },
    },
    orderBy: { createdAt: "desc" },
    select: STORY_SELECT,
  });
  return withStories(rows);
}

/**
 * Public album cards. Lists EVERY album (D-15), including those with no
 * visible photos. Counts and covers consider published, non-trashed photos
 * only. WR-02/D-02: the cover is used only when it is published, not trashed
 * and still a member of THIS album; otherwise the first visible photo.
 */
export async function getPublicAlbumCards(): Promise<PublicAlbumCard[]> {
  "use cache: remote";
  cacheTag(PUBLIC_PHOTOS_TAG);
  cacheLife("hours");
  const albums = await prisma.collection.findMany({
    where: { kind: COLLECTION_KIND.ALBUM },
    orderBy: { date: "desc" },
    select: {
      id: true,
      slug: true,
      title: true,
      description: true,
      date: true,
      coverPhoto: {
        select: {
          id: true,
          published: true,
          deletedAt: true,
          // A nested where cannot reference the parent album id, so the cover's
          // album memberships are selected and compared in the map below.
          collections: {
            where: { collection: { is: { kind: COLLECTION_KIND.ALBUM } } },
            select: { collectionId: true },
          },
        },
      },
      photos: {
        where: PUBLISHED_PHOTO,
        orderBy: [...BY_SORT_ORDER],
        take: 1,
        select: { photo: { select: { id: true } } },
      },
      _count: {
        select: { photos: { where: PUBLISHED_PHOTO } },
      },
    },
  });

  return albums.map((a) => ({
    id: a.id,
    slug: a.slug,
    title: a.title,
    description: a.description,
    date: a.date,
    coverPhotoId:
      a.coverPhoto?.published &&
      a.coverPhoto.deletedAt === null &&
      a.coverPhoto.collections.some((m) => m.collectionId === a.id)
        ? a.coverPhoto.id
        : (a.photos[0]?.photo.id ?? null),
    photoCount: a._count.photos,
  }));
}

/** Album slug shape (DATA-03 slugify output; 80 leaves room for legacy slugs). */
const ALBUM_SLUG_RE = /^[a-z0-9-]{1,80}$/;

type PublicAlbum = {
  title: string;
  description: string | null;
  kind: string;
  photos: PublicPhoto[];
};

/**
 * Public album page data: published, non-trashed photos only, ids only.
 * The slug is part of the cache key, so a malformed (bot-supplied) slug is
 * rejected here and never creates a cache entry (T-47-44).
 */
export async function getPublicAlbumBySlug(
  slug: string,
): Promise<PublicAlbum | null> {
  if (!ALBUM_SLUG_RE.test(slug)) return null;
  return readPublicAlbumBySlug(slug);
}

async function readPublicAlbumBySlug(slug: string): Promise<PublicAlbum | null> {
  "use cache: remote";
  cacheTag(PUBLIC_PHOTOS_TAG);
  cacheLife("hours");
  const album = await prisma.collection.findUnique({
    where: { slug },
    select: {
      title: true,
      description: true,
      kind: true,
      photos: {
        where: PUBLISHED_PHOTO,
        orderBy: [...BY_SORT_ORDER],
        select: { photo: { select: STORY_SELECT } },
      },
    },
  });

  if (!album) return null;

  return {
    title: album.title,
    description: album.description,
    kind: album.kind,
    photos: await withStories(album.photos.map((cp) => cp.photo)),
  };
}

/** Memorial page photos: published, non-trashed only. */
export async function getPublicMemorialPhotos(): Promise<PublicPhoto[]> {
  "use cache: remote";
  cacheTag(PUBLIC_PHOTOS_TAG);
  cacheLife("hours");
  const rows = await prisma.collectionPhoto.findMany({
    where: { collection: { slug: "memorial" }, ...PUBLISHED_PHOTO },
    orderBy: [...BY_SORT_ORDER],
    select: { photo: { select: STORY_SELECT } },
  });

  return withStories(rows.map((cp) => cp.photo));
}

/** Approved, and not taken down since. */
const PUBLIC_MEMORY = { memory: { not: null }, approvedAt: { not: null }, deletedAt: null } as const;
const NEWEST_MEMORY_FIRST = [{ approvedAt: "desc" }, { id: "asc" }] as const;
const MEMORY_SELECT = { about: true, name: true, memory: true, date: true, place: true } as const;

const toPublicMemory = (row: Omit<PublicMemory, "about" | "memory"> & { about: string; memory: string | null }): PublicMemory => ({
  ...row,
  about: row.about === "memorial" ? "memorial" : "family",
  memory: row.memory ?? "",
});

/** Approved memories, newest first: about him, or about the family. */
export async function getPublicMemories(about: SharedAbout): Promise<PublicMemory[]> {
  "use cache: remote";
  cacheTag(PUBLIC_PHOTOS_TAG);
  cacheLife("hours");
  const rows = await prisma.sharedItem.findMany({
    where: { about, ...PUBLIC_MEMORY },
    orderBy: [...NEWEST_MEMORY_FIRST],
    select: MEMORY_SELECT,
  });
  return rows.map(toPublicMemory);
}

/**
 * The home page's newest photos and memories. A shared photo counts from the day
 * it was approved. Featured photos have their own place on that page.
 */
export async function getNewest(): Promise<{ photos: PublicPhoto[]; memories: PublicMemory[] }> {
  "use cache: remote";
  cacheTag(PUBLIC_PHOTOS_TAG);
  cacheLife("hours");
  const [photos, memories] = await Promise.all([
    prisma.photo.findMany({
      where: { ...PUBLIC_PHOTO, collections: { none: { collection: { slug: FEATURED_SLUG } } } },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      take: 4,
      select: STORY_SELECT,
    }),
    prisma.sharedItem.findMany({
      where: PUBLIC_MEMORY,
      orderBy: [...NEWEST_MEMORY_FIRST],
      take: 2,
      select: MEMORY_SELECT,
    }),
  ]);
  return { photos: await withStories(photos), memories: memories.map(toPublicMemory) };
}

/** Each person's photos for their family tree entry, oldest first; undated ones last. */
export async function getPhotosByPerson(): Promise<Record<string, PublicPhoto[]>> {
  "use cache: remote";
  cacheTag(PUBLIC_PHOTOS_TAG);
  cacheLife("hours");
  const rows = await prisma.photo.findMany({
    where: { ...PUBLIC_PHOTO, people: { some: { personId: { not: null } } } },
    orderBy: { createdAt: "asc" },
    select: STORY_SELECT,
  });
  const year = (p: PublicPhoto) => Number(yearOf(p.story?.date) ?? Number.POSITIVE_INFINITY);
  const photos = (await withStories(rows)).sort((a, b) => (year(a) < year(b) ? -1 : year(a) > year(b) ? 1 : 0));

  const byPerson: Record<string, PublicPhoto[]> = {};
  for (const photo of photos) {
    for (const { id } of photo.story?.people ?? []) {
      if (id) (byPerson[id] ??= []).push(photo);
    }
  }
  return byPerson;
}
