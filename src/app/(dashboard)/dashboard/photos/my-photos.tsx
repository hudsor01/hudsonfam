import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { personOptions } from "@/components/family-tree/editor/person-options";
import { DashboardPagination } from "@/components/dashboard/dashboard-pagination";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SectionHeader } from "@/components/ui/section-header";
import { getFamilyTree } from "@/lib/family-tree/store";
import { DASHBOARD_PAGE_SIZE, pageHref, totalPagesFor } from "@/lib/pagination";
import { toPhotoDetails } from "@/lib/photo-details";
import prisma from "@/lib/prisma";
import { NOT_DELETED, WAITING_PHOTO } from "@/lib/soft-delete";
import { plural } from "@/lib/utils";
import { PhotoDetails } from "./photo-details";

const BASE_PATH = "/dashboard/photos";

/** Someone's own photos: what waits for the owner, and what is on the site. */
async function OwnPhotos({ where, skip = 0 }: { where: object; skip?: number }) {
  const [photos, tree] = await Promise.all([
    prisma.photo.findMany({
      where,
      // Waiting ones first: only those still need something from the sender.
      orderBy: [{ published: "asc" }, { createdAt: "desc" }, { id: "desc" }],
      include: { people: { orderBy: { position: "asc" }, select: { personId: true, name: true } } },
      skip,
      take: DASHBOARD_PAGE_SIZE,
    }),
    getFamilyTree(),
  ]);
  const people = personOptions(tree.people);

  return (
    <ul className="grid grid-cols-1 gap-4 min-[360px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
      {photos.map((photo, i) => {
        const { values, saved, suggestion } = toPhotoDetails(photo);
        const name = `photo ${skip + i + 1}`;
        const words = [
          photo.storyCaption,
          photo.people.map((p) => p.name).join(", "),
          photo.storyDate,
          photo.storyPlace,
        ].filter(Boolean);
        return (
          <li key={photo.id} className="flex flex-col rounded-lg border border-border bg-card p-3">
            <a href={`/api/images/${photo.id}?size=original`} target="_blank" rel="noopener">
              <Image
                src={`/api/images/${photo.id}?size=thumbnail`}
                alt={`Your ${name}, opens full size`}
                width={400}
                height={400}
                unoptimized
                className="aspect-square w-full rounded-md bg-muted object-contain"
              />
            </a>
            <p className="mt-2 text-sm font-medium text-foreground">
              {photo.published ? "On the site" : "Waiting for approval"}
            </p>
            {words.length > 0 && (
              <p className="mt-1 break-words text-sm text-muted-foreground">{words.join(" \u00b7 ")}</p>
            )}
            {!photo.published && (
              <div className="mt-auto pt-3">
                <PhotoDetails
                  mode="waiting"
                  photoId={photo.id}
                  photoName={name}
                  initial={values}
                  saved={saved}
                  suggestion={suggestion}
                  people={people}
                />
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** The Photos page of a relative: their own photos, and nothing they can't use. */
export async function MyPhotos({ userId, page }: { userId: string; page: number }) {
  const where = { uploadedById: userId, ...NOT_DELETED };
  const [total, waiting] = await Promise.all([
    prisma.photo.count({ where }),
    prisma.photo.count({ where: { uploadedById: userId, ...WAITING_PHOTO } }),
  ]);
  const totalPages = totalPagesFor(total);
  if (total > 0 && page > totalPages) redirect(pageHref(BASE_PATH, totalPages));

  return (
    <div>
      <SectionHeader title="Your photos" subtitle={total > 0 ? plural(total, "photo") : undefined} />
      {total === 0 ? (
        <Card padding="lg" className="mt-6 text-center">
          <p className="text-foreground">You haven&apos;t sent any photos yet.</p>
          <Button asChild className="mt-4 h-12 px-6 text-base">
            <Link href="/dashboard/photos/upload">Add your first photo</Link>
          </Button>
        </Card>
      ) : (
        <>
          <Button asChild className="mt-2 h-12 px-6 text-base">
            <Link href="/dashboard/photos/upload">Add photos</Link>
          </Button>
          <p className="my-6 max-w-prose text-muted-foreground">
            {waiting > 0
              ? "Richard looks at each photo before it appears on the site. Until then only you and Richard can see it, and you can say who is in it, when and where."
              : "These are all on the site. To change one, ask Richard."}
          </p>
          <OwnPhotos where={where} skip={(page - 1) * DASHBOARD_PAGE_SIZE} />
        </>
      )}
      <DashboardPagination basePath={BASE_PATH} page={page} totalPages={totalPages} />
    </div>
  );
}

/** An admin manages what is on the site; what they sent themselves waits like everyone's. */
export async function MyWaitingPhotos({ userId }: { userId: string }) {
  const where = { uploadedById: userId, ...WAITING_PHOTO };
  const waiting = await prisma.photo.count({ where });
  if (waiting === 0) return null;
  return (
    <section aria-labelledby="my-waiting" className="mb-8">
      <h2 id="my-waiting" className="mb-3 font-serif text-xl text-foreground">
        Yours, waiting for approval ({waiting})
      </h2>
      <OwnPhotos where={where} />
    </section>
  );
}
