import { connection } from "next/server";
import AlbumPhotoGrid from "@/components/public/album-photo-grid";
import { FamilyLinks } from "@/components/public/family-links";
import { Hero } from "@/components/public/hero";
import { Separator } from "@/components/ui/separator";
import { SectionHeader } from "@/components/ui/section-header";
import { Memories } from "@/components/public/memories";
import { ShareLink } from "@/components/public/share-link";
import { PhotoGridPreview } from "@/components/public/photo-grid-preview";
import { getRecipeIndex } from "@/lib/recipes";
import { getFeaturedPhotos, getNewest } from "@/lib/photo-queries";

export default async function HomePage() {
  await connection();

  // Parallel fetch — eliminates waterfall. The recipe index powers the Hero's
  // search; the Photos section is driven by the curated featured collection.
  const [featuredPhotos, newest, index] = await Promise.all([
    getFeaturedPhotos(),
    getNewest(),
    getRecipeIndex(),
  ]);

  return (
    <div>
      <Hero index={index} />

      <Separator />

      <div className="max-w-5xl mx-auto px-5 sm:px-6 py-10 sm:py-14 space-y-12">
        <FamilyLinks />

        {(newest.photos.length > 0 || newest.memories.length > 0) && (
          <section>
            <SectionHeader label="Newest" />
            {newest.photos.length > 0 && (
              <AlbumPhotoGrid photos={newest.photos} className="mt-0 sm:grid-cols-4" />
            )}
            {newest.memories.length > 0 && <Memories memories={newest.memories} preview />}
          </section>
        )}

        {featuredPhotos.length > 0 && (
          <section>
            <SectionHeader label="Photos" action={{ text: "View all photos", href: "/photos" }} />
            <div className="bg-card border border-border rounded-xl p-5">
              <PhotoGridPreview photos={featuredPhotos} />
            </div>
          </section>
        )}

        <div className="flex justify-center">
          <ShareLink />
        </div>
      </div>
    </div>
  );
}
