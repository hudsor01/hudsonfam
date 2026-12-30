import { connection } from "next/server";
import { personOptions } from "@/components/family-tree/editor/person-options";
import { SectionHeader } from "@/components/ui/section-header";
import { getFamilyTree } from "@/lib/family-tree/store";
import { toPhotoDetails, writtenDetails } from "@/lib/photo-details";
import prisma from "@/lib/prisma";
import type { Prisma } from "../../../../../generated/prisma/client";
import { requireRole } from "@/lib/session";
import { toReview, WAITING_SHOWN_MAX } from "@/lib/shared-item";
import { waitingCount, WAITING } from "@/lib/shared-items";
import { daysLeft, WAITING_PHOTO } from "@/lib/soft-delete";
import { daysLeftLabel, formatDeletedDate } from "@/lib/trash-copy";
import { PhotosCard } from "./photos-card";
import { SharedCard, type SharedCardItem } from "./shared-card";

const WITH_PHOTOS = {
  photos: { orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { id: true, takenAt: true } },
} satisfies Prisma.SharedItemInclude;
const SHOWN = 100;

/** Everything sent in, from /share and by signed-in relatives: waiting, on the site, and in the Trash. Owner only. */
export default async function SharedPage() {
  await connection();
  await requireRole(["owner"]);
  const [count, waiting, photos, memories, trash, albums, tree] = await Promise.all([
    waitingCount(),
    prisma.sharedItem.findMany({
      where: WAITING,
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take: SHOWN,
      include: WITH_PHOTOS,
    }),
    prisma.photo.findMany({
      where: WAITING_PHOTO,
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take: WAITING_SHOWN_MAX,
      include: {
        uploadedBy: { select: { name: true } },
        people: { orderBy: { position: "asc" }, select: { personId: true, name: true } },
      },
    }),
    prisma.sharedItem.findMany({
      where: { approvedAt: { not: null }, deletedAt: null },
      orderBy: [{ approvedAt: "desc" }, { id: "asc" }],
      include: WITH_PHOTOS,
    }),
    prisma.sharedItem.findMany({
      where: { deletedAt: { not: null } },
      orderBy: [{ deletedAt: "desc" }, { id: "asc" }],
      take: SHOWN,
      include: WITH_PHOTOS,
    }),
    prisma.collection.findMany({
      where: { kind: "album" },
      orderBy: { title: "asc" },
      select: { id: true, title: true },
    }),
    getFamilyTree(),
  ]);

  const now = new Date();
  const toItem = (row: (typeof waiting)[number]): SharedCardItem => ({
    id: row.id,
    state: row.deletedAt ? "trash" : row.approvedAt ? "live" : "waiting",
    name: row.name,
    about: row.about === "memorial" ? "About Richard Hudson Sr." : "About the family",
    memory: row.memory,
    details: [row.who, row.date, row.place].filter((v) => v !== null),
    when: row.deletedAt ? daysLeftLabel(daysLeft(row.deletedAt, now)) : `Sent ${formatDeletedDate(row.createdAt)}`,
    photoIds: row.photos.map((p) => p.id),
    review: toReview(row),
  });
  const people = personOptions(tree.people);

  // One card for each relative. A photo sent in without an account and put back
  // from the Trash is still under the name of whoever sent it.
  const senders = Map.groupBy(photos, (p) => p.sharedBy ?? p.uploadedById);

  const list = (rows: typeof waiting) => (
    <ul className="mt-4 grid gap-4">
      {rows.map((row) => (
        <SharedCard key={row.id} item={toItem(row)} albums={albums} people={people} />
      ))}
    </ul>
  );

  return (
    <div className="max-w-3xl">
      <SectionHeader
        id="shared-top"
        tabIndex={-1}
        className="outline-none"
        title="Shared"
        subtitle="Photos and memories people sent in. Nothing appears on the site until you approve it."
      />

      <section className="mt-8">
        <h2 className="font-serif text-xl text-foreground">Waiting for you ({count})</h2>
        {count === 0 && <p className="mt-2 text-sm text-muted-foreground">Nothing is waiting.</p>}
        {senders.size > 0 && (
          <ul className="mt-4 grid gap-4">
            {[...senders].map(([key, sent]) => (
              <PhotosCard
                key={key}
                name={sent[0].sharedBy ?? sent[0].uploadedBy.name}
                albums={albums}
                people={people}
                photos={sent.map((photo) => {
                  const { values, suggestion } = toPhotoDetails(photo);
                  return { id: photo.id, details: writtenDetails(photo), initial: values, suggestion };
                })}
              />
            ))}
          </ul>
        )}
        {waiting.length > 0 && list(waiting)}
      </section>

      {memories.length > 0 && (
        <section className="mt-10">
          <h2 className="font-serif text-xl text-foreground">Memories on the site ({memories.length})</h2>
          {list(memories)}
        </section>
      )}

      {trash.length > 0 && (
        <section className="mt-10">
          <h2 className="font-serif text-xl text-foreground">Trash</h2>
          <p className="mt-1 text-sm text-muted-foreground">Erased for good after 30 days, photos included.</p>
          {list(trash)}
        </section>
      )}
    </div>
  );
}
