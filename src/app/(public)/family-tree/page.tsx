import type { Metadata } from "next";
import { connection } from "next/server";
import FamilyTree from "@/components/family-tree/FamilyTree";
import { isFamilyTreeEditor } from "@/lib/family-tree/access";
import { getFamilyTree, loadPeople, recentChanges } from "@/lib/family-tree/store";
import { getPhotosByPerson } from "@/lib/photo-queries";
import { ROOT_ID } from "@/lib/family-tree/tree";
import { sharePreview } from "@/lib/share-preview";
import { getActiveSession } from "@/lib/session";

const title = "Hudson Family Tree";
const description =
  "The Hudson family through the generations, with the records behind each link.";

export const metadata: Metadata = {
  title,
  description,
  // One page to search engines, whoever is open in the address.
  alternates: { canonical: "/family-tree" },
  ...sharePreview({ title, description, path: "/family-tree", image: "tree" }),
};

export default async function FamilyTreePage() {
  await connection();
  const session = await getActiveSession();
  if (!session || !isFamilyTreeEditor(session)) {
    const [tree, photos] = await Promise.all([getFamilyTree(), getPhotosByPerson()]);
    return <FamilyTree tree={tree} photos={photos} />;
  }

  // The owner edits here, so they get the saved copy, not the cached one.
  const [{ people, versions }, photos] = await Promise.all([loadPeople(), getPhotosByPerson()]);
  return (
    <FamilyTree
      tree={{ people, rootId: ROOT_ID }}
      photos={photos}
      editor={{ versions, changes: await recentChanges(people) }}
    />
  );
}
