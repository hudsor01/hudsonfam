import type { Metadata } from "next";
import { connection } from "next/server";
import { sharePreview } from "@/lib/share-preview";
import { ShareForm } from "./share-form";

const title = "Share a photo or memory";
const description = "Send a photo or a memory to the Hudson family. No account needed.";

export const metadata: Metadata = {
  title,
  description,
  // Family find it from the other pages; search engines would bring junk.
  robots: { index: false, follow: true },
  ...sharePreview({ title, description, path: "/share", image: "home" }),
};

export default async function SharePage({
  searchParams,
}: {
  searchParams: Promise<{ about?: string | string[] }>;
}) {
  await connection();
  const { about } = await searchParams;
  return (
    <div className="mx-auto max-w-2xl px-5 py-10 sm:px-7 sm:py-12">
      <ShareForm about={about === "memorial" ? "memorial" : "family"} />
    </div>
  );
}
