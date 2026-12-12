import type { Metadata } from "next";
import { MenuView } from "./menu-client";

export const metadata: Metadata = {
  title: "My Menu",
  description: "Your saved recipe menu.",
  // D-05: per-user utility page, not for search.
  robots: { index: false, follow: false },
};

export default function MyMenuPage() {
  return <MenuView />;
}
