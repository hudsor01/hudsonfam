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
import { personOptions } from "@/components/family-tree/editor/person-options";
import { ALT_COPY } from "@/lib/alt-text-config";
import { getFamilyTree } from "@/lib/family-tree/store";
import { toPhotoDetails } from "@/lib/photo-details";
import {
  altFilterWhere,
  parseAltFilter,
  toAltReviewPhoto,
  type AltFilter,
} from "@/lib/alt-text-state";
import { NOT_DELETED, TRASHED } from "@/lib/soft-delete";
import {
  DASHBOARD_PAGE_SIZE,
  pageHref,
  parsePageParam,
  totalPagesFor,
} from "@/lib/pagination";
import { photoLabel, plural } from "@/lib/utils";
import {
  actorFromSession,
  canAddPhotoToCollection,
  canDeletePhoto,
  canEditPhoto,
  isAdminish,
} from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { AltTextReview } from "./alt-text-review";
import { PhotoActions } from "./photo-actions";
import { PhotoDetails } from "./photo-details";
import { QueueMissingButton } from "./queue-missing-button";
import { ReviewAllButton } from "./review-all-button";

const BASE_PATH = "/dashboard/photos";
const TRASH_PATH = "/dashboard/photos/trash";

/** Most photos handed to one review sitting; the rest come in the next. */
const REVIEW_SITTING_MAX = 100;

const PILL_BASE =
  "text-sm text-muted-foreground hover:text-foreground bg-card border border-border rounded-lg px-3 py-1.5 transition-colors";
const PILL_ACTIVE = "bg-secondary text-foreground border-ring";

const EMPTY_COPY = {
  review: ALT_COPY.emptyReview,
  queued: ALT_COPY.emptyQueued,
  missing: ALT_COPY.emptyMissing,
} as const;

export default async function PhotosPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string | string[]; alt?: string | string[] }>;
}) {
  await connection();
  const session = await requireRole(["owner", "admin", "member"]);
  const actor = actorFromSession(session);
  const canDelete = canDeletePhoto(actor);
  const isOwner = actor.role === "owner";
  const sp = await searchParams;
  const page = parsePageParam(sp.page);
  // T-49-48: ?alt is whitelisted; anything else is "all".
  const filter = parseAltFilter(sp.alt);
  const basePath = filter === "all" ? BASE_PATH : `${BASE_PATH}?alt=${filter}`;
  const admin = isAdminish(actor);
  // Members can only act on their own photos, so the filtered views and
  // their counts are scoped to their uploads; "All photos" stays unscoped.
  const scope = admin ? {} : { uploadedById: actor.id };
  const listWhere = {
    ...NOT_DELETED,
    ...altFilterWhere(filter),
    ...(filter === "all" ? {} : scope),
  };
  const countWhere = (f: AltFilter) => ({ ...NOT_DELETED, ...scope, ...altFilterWhere(f) });

  // D-08: the Trash is owner-only, so its count is queried (and its link
  // rendered) only for the owner.
  const [
    totalPhotos,
    reviewCount,
    queuedCount,
    missingCount,
    collections,
    trashCount,
  ] = await Promise.all([
    prisma.photo.count({ where: listWhere }),
    prisma.photo.count({ where: countWhere("review") }),
    prisma.photo.count({ where: countWhere("queued") }),
    prisma.photo.count({ where: countWhere("missing") }),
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
    redirect(pageHref(basePath, totalPages));
  }

  const photos = await prisma.photo.findMany({
    where: listWhere,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    include: {
      collections: { select: { collectionId: true } },
      people: { orderBy: { position: "asc" }, select: { personId: true, name: true } },
    },
    skip: (page - 1) * DASHBOARD_PAGE_SIZE,
    take: DASHBOARD_PAGE_SIZE,
  });

  // What visitors read about a photo is the owner's to write.
  const treePeople = isOwner ? personOptions((await getFamilyTree()).people) : [];

  const toReview =
    filter === "review" && totalPhotos > 0
      ? await prisma.photo.findMany({
          where: listWhere,
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          take: REVIEW_SITTING_MAX,
          select: {
            id: true,
            altText: true,
            altReviewedAt: true,
            altRequestedAt: true,
            altAttemptedAt: true,
            altGeneratedAt: true,
          },
        })
      : [];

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

      <div className="flex flex-wrap gap-3 mt-4 mb-6">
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
        {admin && <QueueMissingButton count={missingCount} />}
        <a
          href="/dashboard/photos/upload"
          className="text-sm text-primary-foreground bg-primary hover:bg-primary/90 rounded-lg px-4 py-2 transition-colors"
        >
          Upload Photos
        </a>
      </div>

      <nav
        id="alt-filter-nav"
        aria-label={ALT_COPY.filterNavLabel}
        tabIndex={-1}
        className="flex flex-wrap items-center gap-2 mb-6 outline-none"
      >
        {(
          [
            ["all", ALT_COPY.filterAll, BASE_PATH],
            ["review", ALT_COPY.filterReview(reviewCount), `${BASE_PATH}?alt=review`],
            ["queued", ALT_COPY.filterQueued(queuedCount), `${BASE_PATH}?alt=queued`],
            ["missing", ALT_COPY.filterMissing(missingCount), `${BASE_PATH}?alt=missing`],
          ] as const
        ).map(([key, label, href]) => (
          <Link
            key={key}
            href={href}
            aria-current={filter === key ? "page" : undefined}
            className={cn(PILL_BASE, filter === key && PILL_ACTIVE)}
          >
            {label}
          </Link>
        ))}
      </nav>

      {toReview.length > 0 && (
        <div className="-mt-2 mb-6">
          <ReviewAllButton
            items={toReview.map((p) => ({ photoId: p.id, review: toAltReviewPhoto(p) }))}
          />
        </div>
      )}

      {photos.length === 0 && filter !== "all" ? (
        <Card padding="lg" className="text-center">
          <p className="text-sm font-medium text-foreground">{EMPTY_COPY[filter].heading}</p>
          <p className="text-sm text-muted-foreground mt-1">{EMPTY_COPY[filter].body}</p>
          <div className="mt-4">
            <Button variant="outline" size="sm" asChild>
              <Link href={BASE_PATH}>{ALT_COPY.showAll}</Link>
            </Button>
          </div>
        </Card>
      ) : photos.length === 0 ? (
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
          {photos.map((photo, i) => {
            // IN-B05: untitled photos are told apart by alt text or position.
            const photoName = photoLabel(
              [photo.title, photo.altText],
              (page - 1) * DASHBOARD_PAGE_SIZE + i + 1,
            );
            const { values, saved, suggestion } = toPhotoDetails(photo);
            return (
              <div
                key={photo.id}
                className="group relative bg-card border border-border rounded-lg overflow-hidden"
              >
                <div className="aspect-square overflow-hidden">
                  <Image
                    src={`/api/images/${photo.id}?size=thumbnail`}
                    alt={photo.altText || photo.title || "Photo"}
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
                  {isOwner && photo.sharedBy && (
                    <p className="text-xs text-muted-foreground truncate">Shared by {photo.sharedBy}</p>
                  )}
                  {canEditPhoto(actor, photo) && (
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <AltTextReview
                        photoId={photo.id}
                        photoName={photoName}
                        review={toAltReviewPhoto(photo)}
                      />
                      {isOwner && (
                        <PhotoDetails
                          photoId={photo.id}
                          photoName={photoName}
                          initial={values}
                          saved={saved}
                          suggestion={suggestion}
                          people={treePeople}
                        />
                      )}
                    </div>
                  )}
                </div>
                <div
                  data-slot="photo-actions"
                  className="absolute top-1 right-1 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 focus-within:opacity-100 has-[[data-state=open]]:opacity-100 [@media(hover:none)]:opacity-100"
                >
                  <PhotoActions
                    photoId={photo.id}
                    photoName={photoName}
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
            );
          })}
        </div>
      )}

      <DashboardPagination basePath={basePath} page={page} totalPages={totalPages} />
    </div>
  );
}
