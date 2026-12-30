import prisma from "@/lib/prisma";
import { connection } from "next/server";
import { requireRole } from "@/lib/session";
import { FEATURED_SLUG, FEATURED_MAX } from "@/lib/featured";
import { NOT_DELETED, PUBLIC_PHOTO } from "@/lib/soft-delete";
import { SectionHeader } from "@/components/ui/section-header";
import { DashboardBreadcrumbs } from "@/components/dashboard/breadcrumbs";
import { Badge } from "@/components/ui/badge";
import { SortablePhotoGrid } from "@/components/dashboard/sortable-photo-grid";
import { PhotoLibraryPicker } from "@/app/(dashboard)/dashboard/memorial/media/photo-library-picker";
import { PhotoGridPreview } from "@/components/public/photo-grid-preview";
import { toPublicPhoto } from "@/lib/public-photo";

export default async function FeaturedPhotosPage() {
  await connection();
  await requireRole(["owner"]);

  // Resolve the featured surface collection by slug. Trashed members keep their
  // CollectionPhoto rows (D-06) but are hidden here and do not count toward the
  // cap (D-21).
  const featured = await prisma.collection.findUnique({
    where: { slug: FEATURED_SLUG },
    include: {
      photos: {
        where: { photo: NOT_DELETED },
        include: { photo: true },
        orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      },
    },
  });

  // Absent state: the seed migration creates the row (DATA-05), so a missing
  // row means the migrations have not been applied.
  if (!featured) {
    return (
      <div>
        <DashboardBreadcrumbs
          items={[{ label: "Photos", href: "/dashboard/photos" }, { label: "Featured" }]}
        />
        <SectionHeader
          title="Featured Photos"
          subtitle="Manage the homepage 3×3 featured grid"
          action={{ text: "Back to Photos", href: "/dashboard/photos" }}
        />
        <div className="mt-8 bg-card border border-border rounded-xl px-5 py-10 text-center">
          <p className="text-sm text-muted-foreground">
            The Featured collection is missing. Apply the latest database migrations, then reload this page.
          </p>
          <p className="mt-2 text-xs text-muted-foreground">
            Expected collection slug: &ldquo;{FEATURED_SLUG}&rdquo;
          </p>
        </div>
      </div>
    );
  }

  // Build photo items and library (all photos not already featured)
  const featuredPhotoIds = new Set(featured.photos.map((cp) => cp.photoId));

  const photoItems = featured.photos.map((cp) => ({
    photoId: cp.photoId,
    caption: cp.caption ?? cp.photo.caption,
    altText: cp.photo.altText,
    layout: cp.layout,
  }));

  const allPhotos = await prisma.photo.findMany({
    where: PUBLIC_PHOTO,
    orderBy: { createdAt: "desc" },
    select: { id: true, title: true, caption: true, altText: true },
  });
  const libraryPhotos = allPhotos.filter((p) => !featuredPhotoIds.has(p.id));

  // Map featured photos for the PhotoGridPreview (grid-cols-3, mirrors homepage,
  // which shows at most FEATURED_MAX even when a restore pushed the count over)
  const previewPhotos = featured.photos
    .slice(0, FEATURED_MAX)
    .map((cp) => toPublicPhoto(cp.photo));

  // D-21: the cap counts only non-trashed members. A restore can push the
  // count above FEATURED_MAX; the homepage then shows the first FEATURED_MAX.
  const featuredCount = photoItems.length;
  const isFull = featuredCount >= FEATURED_MAX;
  const overBy = featuredCount - FEATURED_MAX;

  return (
    <div>
      <DashboardBreadcrumbs
        items={[{ label: "Photos", href: "/dashboard/photos" }, { label: "Featured" }]}
      />
      <SectionHeader
        title="Featured Photos"
        subtitle={`${featuredCount} / ${FEATURED_MAX} featured — controls the homepage 3×3 grid`}
        action={{ text: "Back to Photos", href: "/dashboard/photos" }}
      />

      {/* ── Live Preview ── */}
      <div className="mt-8">
        <div className="flex items-center gap-3 mb-4">
          <h2 className="text-xs font-sans font-semibold tracking-[3px] text-primary uppercase">
            Live Preview
          </h2>
          <Badge variant="primary" className="text-foreground">{featuredCount} / {FEATURED_MAX}</Badge>
          {overBy > 0 ? (
            <span className="text-xs text-muted-foreground">
              Over the limit: the homepage shows the first {FEATURED_MAX}. Remove {overBy} to choose.
            </span>
          ) : (
            isFull && <span className="text-xs text-muted-foreground">(cap reached)</span>
          )}
        </div>

        {previewPhotos.length > 0 ? (
          <div className="max-w-md">
            <PhotoGridPreview photos={previewPhotos} />
          </div>
        ) : (
          <div className="bg-card border border-border rounded-xl px-5 py-8 text-center max-w-md">
            <p className="text-sm text-muted-foreground">
              No featured photos yet. Add photos from the library below.
            </p>
          </div>
        )}
      </div>

      {/* ── Current Featured Photos — sortable/reorderable ── */}
      <div className="mt-8">
        <div className="flex items-center gap-3 mb-4">
          <h2 className="text-xs font-sans font-semibold tracking-[3px] text-primary uppercase">
            Featured Order
          </h2>
          <Badge variant="primary" className="text-foreground">{featuredCount}</Badge>
        </div>

        <SortablePhotoGrid collectionId={featured.id} items={photoItems} />
      </div>

      {/* ── Add from library ── */}
      <div className="mt-6 bg-card border border-border rounded-xl p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-xs font-sans font-semibold tracking-[3px] text-gold uppercase">
            Add from Library
          </h3>
          {isFull && (
            <span className="text-xs text-muted-foreground">
              Remove a photo to add another
            </span>
          )}
        </div>
        <PhotoLibraryPicker
          collectionId={featured.id}
          photos={libraryPhotos}
          label="featured collection"
          disabled={isFull}
        />
      </div>
    </div>
  );
}
