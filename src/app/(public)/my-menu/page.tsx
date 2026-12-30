import type { Metadata } from "next";
import { sharePreview } from "@/lib/share-preview";
import { MenuView } from "./menu-client";

const title = "My Menu";
const description = "Your saved recipe menu.";

export const metadata: Metadata = {
  title,
  description,
  ...sharePreview({ title, description, path: "/my-menu", image: "recipes" }),
  // D-05: per-user utility page, not for search.
  robots: { index: false, follow: false },
};

export default function MyMenuPage() {
  return <MenuView />;
}
