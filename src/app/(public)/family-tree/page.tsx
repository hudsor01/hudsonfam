import type { Metadata } from "next";
import { connection } from "next/server";
import FamilyTree from "@/components/family-tree/FamilyTree";
import { isFamilyTreeEditor } from "@/lib/family-tree/access";
import { getFamilyTree } from "@/lib/family-tree/store";
import { getActiveSession } from "@/lib/session";

const title = "Hudson Family Tree";
const description =
  "The Hudson family through the generations, with the records behind each link.";

export const metadata: Metadata = {
  title,
  description,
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
  const [tree, session] = await Promise.all([getFamilyTree(), getActiveSession()]);
  return (
    <FamilyTree
      tree={tree}
      canEdit={session !== null && isFamilyTreeEditor(session)}
    />
  );
}
