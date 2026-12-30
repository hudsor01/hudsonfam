import type { Metadata } from "next";
import { getPublicAlbumBySlug } from "@/lib/photo-queries";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import Link from "next/link";
import { SectionHeader } from "@/components/ui/section-header";
import AlbumPhotoGrid from "@/components/public/album-photo-grid";
import { sharePreview } from "@/lib/share-preview";
import { plural } from "@/lib/utils";

interface AlbumPageProps {
  params: Promise<{ album: string }>;
}

export async function generateMetadata({ params }: AlbumPageProps): Promise<Metadata> {
  // Request-time, like the page body: the album comes from the same cached
  // reader, which prerendering would otherwise fill at build time.
  await connection();
  const { album: slug } = await params;
  const album = await getPublicAlbumBySlug(slug);
  if (!album || album.kind !== "album") return { title: "Album Not Found" };

  const { title } = album;
  const description =
    album.description || `${plural(album.photos.length, "photo")} from the Hudson family.`;
  const cover = album.photos[0];
  return {
    title,
    description,
    ...sharePreview({
      title,
      description,
      path: `/photos/${slug}`,
      image: cover ? { photoId: cover.id, alt: cover.alt ?? title } : "photos",
    }),
  };
}

export default async function AlbumPage({ params }: AlbumPageProps) {
  // Fully dynamic (like the other auth-aware/DB-backed public pages): opt out of
  // prerendering before the uncached collection+photos read under Cache Components.
  await connection();
  const { album: slug } = await params;

  const collection = await getPublicAlbumBySlug(slug);

  if (!collection || collection.kind !== "album") {
    notFound();
  }

  // Published photos only, ids only (SEC-03).
  const photos = collection.photos;

  return (
    <div className="max-w-5xl mx-auto px-7 py-12">
      {/* Breadcrumb */}
      <div className="mb-6">
        <Link
          href="/photos"
          className="text-muted-foreground text-sm hover:text-primary transition-colors"
        >
          Photos
        </Link>
        <span className="text-muted-foreground text-sm mx-2">/</span>
        <span className="text-foreground text-sm">{collection.title}</span>
      </div>

      <SectionHeader
        title={collection.title}
        subtitle={
          collection.description ||
          (photos.length > 0
            ? `${photos.length} ${photos.length === 1 ? "photo" : "photos"}`
            : undefined)
        }
      />

      {photos.length === 0 ? (
        <p className="text-muted-foreground text-sm mt-8">
          This album is empty.
        </p>
      ) : (
        <AlbumPhotoGrid photos={photos} />
      )}
    </div>
  );
}
