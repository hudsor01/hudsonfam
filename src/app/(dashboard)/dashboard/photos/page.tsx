import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import prisma from "@/lib/prisma";
import { SectionHeader } from "@/components/ui/section-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DashboardPagination } from "@/components/dashboard/dashboard-pagination";
import { deletePhoto } from "@/lib/dashboard-actions";
import { requireRole } from "@/lib/session";
import { NOT_DELETED, TRASHED } from "@/lib/soft-delete";
import {
  DASHBOARD_PAGE_SIZE,
  pageHref,
  parsePageParam,
  totalPagesFor,
} from "@/lib/pagination";
import { plural } from "@/lib/utils";
import {
  actorFromSession,
  canAddPhotoToCollection,
  canDeletePhoto,
} from "@/lib/permissions";
import { PhotoActions } from "./photo-actions";

const BASE_PATH = "/dashboard/photos";
const TRASH_PATH = "/dashboard/photos/trash";

export default async function PhotosPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  await connection();
  const session = await requireRole(["owner", "admin", "member"]);
  const actor = actorFromSession(session);
  const canDelete = canDeletePhoto(actor);
  const isOwner = actor.role === "owner";
  const page = parsePageParam((await searchParams).page);

  // D-08: the Trash is owner-only, so its count is queried (and its link
  // rendered) only for the owner.
  const [totalPhotos, collections, trashCount] = await Promise.all([
    prisma.photo.count({ where: NOT_DELETED }),
    prisma.collection.findMany({
      orderBy: { title: "asc" },
      select: { id: true, title: true, kind: true, createdById: true },
    }),
    isOwner ? prisma.photo.count({ where: TRASHED }) : Promise.resolve(0),
  ]);

  // DATA-02: a page past the end goes to the last page, so the list query
  // below never runs with an out-of-range offset.
  const totalPages = totalPagesFor(totalPhotos);
  if (totalPhotos > 0 && page > totalPages) {
    redirect(pageHref(BASE_PATH, totalPages));
  }

  const photos = await prisma.photo.findMany({
    where: NOT_DELETED,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    include: {
      collections: { select: { collectionId: true } },
    },
    skip: (page - 1) * DASHBOARD_PAGE_SIZE,
    take: DASHBOARD_PAGE_SIZE,
  });

  const subtitle =
    totalPages > 1
      ? `${plural(totalPhotos, "photo")} · Page ${page} of ${totalPages}`
      : plural(totalPhotos, "photo");

  // Build a collectionId → title lookup for album-kind collections only
  const albumMap = new Map(
    collections
      .filter((c) => c.kind === "album")
      .map((c) => [c.id, c.title])
  );

  return (
    <div>
      <SectionHeader
        title="Photos"
        subtitle={subtitle}
        action={{ text: "+ Upload", href: "/dashboard/photos/upload" }}
      />

      <div className="flex gap-3 mt-4 mb-6">
        <Link
          href="/dashboard/photos/albums"
          className="text-sm text-muted-foreground hover:text-foreground bg-card border border-border rounded-lg px-4 py-2 transition-colors"
        >
          Manage Collections
        </Link>
        {isOwner && (
          <Link
            href="/dashboard/photos/featured"
            className="text-sm text-muted-foreground hover:text-foreground bg-card border border-border rounded-lg px-4 py-2 transition-colors"
          >
            Manage Featured
          </Link>
        )}
        {isOwner && (
          <Link
            href={TRASH_PATH}
            className="text-sm text-muted-foreground hover:text-foreground bg-card border border-border rounded-lg px-4 py-2 transition-colors"
          >
            {trashCount > 0 ? `Trash (${trashCount})` : "Trash"}
          </Link>
        )}
        <a
          href="/dashboard/photos/upload"
          className="text-sm text-primary-foreground bg-primary hover:bg-primary/90 rounded-lg px-4 py-2 transition-colors"
        >
          Upload Photos
        </a>
      </div>

      {photos.length === 0 ? (
        <Card padding="lg" className="text-center">
          <p className="text-muted-foreground text-sm">No photos uploaded yet.</p>
          {isOwner && trashCount > 0 && (
            <p className="text-sm text-muted-foreground mt-1">
              {plural(trashCount, "photo")} in Trash.
            </p>
          )}
          <a
            href="/dashboard/photos/upload"
            className="inline-block mt-3 text-sm text-primary hover:text-primary/80 transition-colors"
          >
            Upload your first photo
          </a>
          {isOwner && trashCount > 0 && (
            <div className="mt-4">
              <Button variant="outline" size="sm" asChild>
                <Link href={TRASH_PATH}>Open Trash</Link>
              </Button>
            </div>
          )}
        </Card>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
          {photos.map((photo) => (
            <div
              key={photo.id}
              className="group relative bg-card border border-border rounded-lg overflow-hidden"
            >
              <div className="aspect-square overflow-hidden">
                <Image
                  src={`/api/images/${photo.id}?size=thumbnail`}
                  alt={photo.title || "Photo"}
                  width={400}
                  height={300}
                  className="w-full h-full object-cover"
                  loading="lazy"
                  unoptimized
                />
              </div>
              <div className="p-2">
                <p className="text-xs text-muted-foreground truncate">
                  {photo.collections
                    .map((c) => albumMap.get(c.collectionId))
                    .find(Boolean) ?? "All Photos"}
                </p>
              </div>
              <div
                data-slot="photo-actions"
                className="absolute top-1 right-1 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 focus-within:opacity-100 has-[[data-state=open]]:opacity-100 [@media(hover:none)]:opacity-100"
              >
                <PhotoActions
                  photoId={photo.id}
                  photoName={photo.title || "photo"}
                  role={actor.role}
                  isPhotoOwner={photo.uploadedById === actor.id}
                  collections={collections
                    .filter((c) => canAddPhotoToCollection(actor, c, photo))
                    .map(({ id, title, kind }) => ({ id, title, kind }))}
                  memberCollectionIds={photo.collections.map((c) => c.collectionId)}
                  {...(canDelete && {
                    deleteAction: async () => {
                      "use server";
                      return deletePhoto(photo.id);
                    },
                  })}
                />
              </div>
            </div>
          ))}
        </div>
      )}

      <DashboardPagination basePath={BASE_PATH} page={page} totalPages={totalPages} />
    </div>
  );
}
