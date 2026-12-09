import type { Metadata } from "next";
import { MenuView } from "./menu-client";

export const metadata: Metadata = {
  title: "My Menu",
  description: "Your saved recipe menu.",
};

export default function MyMenuPage() {
  return <MenuView />;
}
