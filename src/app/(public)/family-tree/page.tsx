import type { Metadata } from "next";
import { connection } from "next/server";
import FamilyTree from "@/components/family-tree/FamilyTree";
import { isFamilyTreeEditor } from "@/lib/family-tree/access";
import { getFamilyTree } from "@/lib/family-tree/store";
import { getActiveSession } from "@/lib/session";

export const metadata: Metadata = {
  title: "Hudson Family Tree",
  description: "The Hudson family through the generations, with the records behind each link.",
};

export default async function FamilyTreePage({
  searchParams,
}: {
  searchParams: Promise<{ person?: string | string[] }>;
}) {
  await connection();
  const [tree, { person }, session] = await Promise.all([
    getFamilyTree(),
    searchParams,
    getActiveSession(),
  ]);
  return (
    <FamilyTree
      tree={tree}
      initialPerson={typeof person === "string" ? person : undefined}
      canEdit={session !== null && isFamilyTreeEditor(session)}
    />
  );
}
