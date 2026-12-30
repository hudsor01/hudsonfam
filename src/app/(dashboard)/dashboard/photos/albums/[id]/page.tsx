import prisma from "@/lib/prisma";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { SectionHeader } from "@/components/ui/section-header";
import { DashboardBreadcrumbs } from "@/components/dashboard/breadcrumbs";
import { SortablePhotoGrid } from "@/components/dashboard/sortable-photo-grid";
import { PhotoLibraryPicker } from "../../../memorial/media/photo-library-picker";
import { CollectionForm } from "../collection-form";
import { DeleteCollectionButton } from "./delete-collection-button";
import { updateCollection } from "@/lib/collection-actions";
import { getUncollectedPhotos } from "@/lib/photo-queries";
import { requireRole } from "@/lib/session";
import { NOT_DELETED } from "@/lib/soft-delete";
import { actorFromSession } from "@/lib/permissions";
import type { ActionResult } from "@/lib/action-result";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function EditCollectionPage({ params }: Props) {
  await connection();
  const { id } = await params;
  const session = await requireRole(["owner", "admin"]);
  const actor = actorFromSession(session);

  const collection = await prisma.collection.findUnique({
    where: { id },
    include: {
      // Trashed photos keep their memberships but are hidden (D-06).
      photos: {
        where: { photo: NOT_DELETED },
        include: { photo: true },
        orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      },
    },
  });

  if (!collection) {
    notFound();
  }

  // Surface collections (memorial, featured) reached by id are owner-only (D-06).
  if (collection.kind === "surface") await requireRole(["owner"]);

  const showPicker = collection.kind === "album";

  const photoItems = collection.photos.map((cp) => ({
    photoId: cp.photoId,
    caption: cp.caption ?? cp.photo.caption,
    altText: cp.photo.altText,
    layout: cp.layout,
  }));

  // Album picker library: uncollected photos.
  const uncollectedPhotos = showPicker ? await getUncollectedPhotos() : [];

  const libraryPhotos = uncollectedPhotos.map((p) => ({
    id: p.id,
    title: p.title,
    caption: p.caption,
    altText: p.altText,
  }));

  async function handleUpdate(input: {
    title: string;
    description?: string;
  }): Promise<ActionResult> {
    "use server";
    return updateCollection(id, input);
  }

  const title =
    collection.kind === "surface"
      ? `${collection.title} (Surface)`
      : "Edit Collection";

  return (
    <div>
      <DashboardBreadcrumbs
        items={[
          { label: "Photos", href: "/dashboard/photos" },
          { label: "Collections", href: "/dashboard/photos/albums" },
          { label: collection.title },
        ]}
      />
      <div className="flex items-start justify-between gap-4">
        <SectionHeader
          title={title}
          subtitle={`${collection.photos.length} photo${collection.photos.length !== 1 ? "s" : ""}`}
        />
        {collection.kind === "album" && actor.role === "owner" && (
          <div className="mt-1 shrink-0">
            <DeleteCollectionButton
              collectionId={collection.id}
              collectionTitle={collection.title}
            />
          </div>
        )}
      </div>

      <div className="mt-6">
        <CollectionForm
          action={handleUpdate}
          initial={{
            title: collection.title,
            description: collection.description,
          }}
        />
      </div>

      <div className="mt-8">
        <h3 className="text-xs font-sans font-semibold tracking-[3px] text-primary uppercase mb-4">
          Photos
        </h3>
        <SortablePhotoGrid
          collectionId={collection.id}
          items={photoItems}
        />
      </div>

      {showPicker && (
        <div className="mt-6 bg-card border border-border rounded-xl p-5">
          <h3 className="text-xs font-sans font-semibold tracking-[3px] text-gold uppercase mb-4">
            Add from Library
          </h3>
          <PhotoLibraryPicker
            collectionId={collection.id}
            photos={libraryPhotos}
            label={collection.title}
          />
        </div>
      )}
    </div>
  );
}
