import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import prisma from "@/lib/prisma";
import { SectionHeader } from "@/components/ui/section-header";
import { Card } from "@/components/ui/card";
import { deletePhoto } from "@/lib/dashboard-actions";
import { requireRole } from "@/lib/session";
import { NOT_DELETED } from "@/lib/soft-delete";
import {
  actorFromSession,
  canAddPhotoToCollection,
  canDeletePhoto,
} from "@/lib/permissions";
import { PhotoActions } from "./photo-actions";

export default async function PhotosPage() {
  await connection();
  const session = await requireRole(["owner", "admin", "member"]);
  const actor = actorFromSession(session);
  const canDelete = canDeletePhoto(actor);
  const [photos, totalPhotos, collections] = await Promise.all([
    prisma.photo.findMany({
      where: NOT_DELETED,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      include: {
        collections: { select: { collectionId: true } },
      },
      take: 60,
    }),
    prisma.photo.count({ where: NOT_DELETED }),
    prisma.collection.findMany({
      orderBy: { title: "asc" },
      select: { id: true, title: true, kind: true, createdById: true },
    }),
  ]);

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
        subtitle={`${totalPhotos} photos total`}
        action={{ text: "+ Upload", href: "/dashboard/photos/upload" }}
      />

      <div className="flex gap-3 mt-4 mb-6">
        <Link
          href="/dashboard/photos/albums"
          className="text-sm text-muted-foreground hover:text-foreground bg-card border border-border rounded-lg px-4 py-2 transition-colors"
        >
          Manage Collections
        </Link>
        {actor.role === "owner" && (
          <Link
            href="/dashboard/photos/featured"
            className="text-sm text-muted-foreground hover:text-foreground bg-card border border-border rounded-lg px-4 py-2 transition-colors"
          >
            Manage Featured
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
          <a
            href="/dashboard/photos/upload"
            className="inline-block mt-3 text-sm text-primary hover:text-primary/80 transition-colors"
          >
            Upload your first photo
          </a>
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
              <div className="absolute top-1 right-1 opacity-0 group-hover:opacity-100 transition-opacity">
                <PhotoActions
                  photoId={photo.id}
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
    </div>
  );
}
