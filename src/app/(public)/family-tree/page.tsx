import type { Metadata } from "next";
import FamilyTree from "@/components/family-tree/FamilyTree";
import { PEOPLE, ROOT_ID } from "@/lib/family-tree/people";

export const metadata: Metadata = {
  title: "Hudson Family Tree",
  description: "Eleven generations of the Hudson family, with the records behind each link.",
};

export default function FamilyTreePage() {
  return <FamilyTree tree={{ people: PEOPLE, rootId: ROOT_ID }} />;
}
