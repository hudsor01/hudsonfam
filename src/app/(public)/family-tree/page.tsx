import type { Metadata } from "next";
import { connection } from "next/server";
import FamilyTree from "@/components/family-tree/FamilyTree";
import { getFamilyTree } from "@/lib/family-tree/store";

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
  const [tree, { person }] = await Promise.all([getFamilyTree(), searchParams]);
  return (
    <FamilyTree tree={tree} initialPerson={typeof person === "string" ? person : undefined} />
  );
}
