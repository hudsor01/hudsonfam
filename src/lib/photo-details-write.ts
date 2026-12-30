import "server-only";
import type { PhotoDetailsValues } from "@/lib/photo-details";
import type { Prisma } from "../../generated/prisma/client";

type Tx = Prisma.TransactionClient;

/**
 * Writes what a photo says about itself. People in the family tree get their
 * name from the tree, not from the form; someone deleted from the tree since
 * keeps the name the photo already has. False when a person can't be found.
 */
export async function writeDetails(
  tx: Tx,
  photo: { id: string; people: { personId: string | null; name: string }[] },
  { caption, date, place, people }: PhotoDetailsValues,
): Promise<boolean> {
  const ids = people.flatMap((p) => p.personId ?? []);
  const inTree = await tx.familyPerson.findMany({
    where: { id: { in: ids } },
    select: { id: true, name: true },
  });
  const names = new Map([
    ...photo.people.map((p) => [p.personId, p.name] as const),
    ...inTree.map((p) => [p.id, p.name] as const),
  ]);
  if (!ids.every((id) => names.has(id))) return false;

  await tx.photo.update({
    where: { id: photo.id },
    data: { storyCaption: caption || null, storyDate: date || null, storyPlace: place || null },
  });
  await tx.photoPerson.deleteMany({ where: { photoId: photo.id } });
  await tx.photoPerson.createMany({
    data: people.map(({ personId, name }, position) => ({
      photoId: photo.id,
      personId,
      name: personId ? names.get(personId)! : name,
      position,
    })),
  });
  return true;
}
