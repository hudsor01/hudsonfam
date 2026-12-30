import type { Metadata } from "next";
import { connection } from "next/server";
import FamilyTree from "@/components/family-tree/FamilyTree";
import { isFamilyTreeEditor } from "@/lib/family-tree/access";
import { getFamilyTree, loadPeople, recentChanges } from "@/lib/family-tree/store";
import { ROOT_ID } from "@/lib/family-tree/tree";
import { getActiveSession } from "@/lib/session";

const title = "Hudson Family Tree";
const description =
  "The Hudson family through the generations, with the records behind each link.";

export const metadata: Metadata = {
  title,
  description,
  // One page to search engines, whoever is open in the address.
  alternates: { canonical: "/family-tree" },
  // Set here, or a shared link would show the site's own preview.
  openGraph: {
    type: "website",
    locale: "en_US",
    siteName: "The Hudson Family",
    url: "/family-tree",
    title,
    description,
  },
  twitter: { card: "summary", title, description },
};

export default async function FamilyTreePage() {
  await connection();
  const session = await getActiveSession();
  if (!session || !isFamilyTreeEditor(session)) return <FamilyTree tree={await getFamilyTree()} />;

  // The owner edits here, so they get the saved copy, not the cached one.
  const { people, versions } = await loadPeople();
  return (
    <FamilyTree
      tree={{ people, rootId: ROOT_ID }}
      editor={{ versions, changes: await recentChanges(people) }}
    />
  );
}
