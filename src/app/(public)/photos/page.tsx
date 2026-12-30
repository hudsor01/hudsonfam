import type { Metadata } from "next";
import Image from "next/image";
import { connection } from "next/server";
import Link from "next/link";
import { SectionHeader } from "@/components/ui/section-header";
import { Memories } from "@/components/public/memories";
import { ShareLink } from "@/components/public/share-link";
import AlbumPhotoGrid from "@/components/public/album-photo-grid";
import { sharePreview } from "@/lib/share-preview";
import {
  getPublicAlbumCards,
  getPublicMemories,
  getPublicUncollectedPhotos,
} from "@/lib/photo-queries";

const title = "Photos";
const description = "Browse our family photos";

export const metadata: Metadata = {
  title,
  description,
  ...sharePreview({ title, description, path: "/photos", image: "photos" }),
};

export default async function PhotosPage() {
  await connection();
  const [collections, allPhotos, memories] = await Promise.all([
    // Every album is listed (D-15); covers and counts are published-only.
    getPublicAlbumCards(),
    // All Photos = published photos in NO album-kind collection.
    getPublicUncollectedPhotos(),
    getPublicMemories("family"),
  ]);

  return (
    <div className="max-w-5xl mx-auto px-7 py-12">
      <SectionHeader title="Photos" subtitle="Family moments captured" />
      <ShareLink />

      {/* Albums */}
      {collections.length > 0 && (
        <section className="mt-10">
          <h2 className="text-xs font-sans font-semibold tracking-[3px] text-primary uppercase mb-5">
            Albums
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {collections.map((collection) => {
              const { coverPhotoId, photoCount } = collection;

              return (
                <Link
                  key={collection.id}
                  href={`/photos/${collection.slug}`}
                  className="group block"
                >
                  <div className="bg-card border border-border rounded-xl overflow-hidden hover:border-primary/40 transition-colors">
                    {/* Cover image */}
                    <div className="@container aspect-[4/3] bg-background overflow-hidden">
                      {coverPhotoId ? (
                        <Image
                          src={`/api/images/${coverPhotoId}?size=thumbnail`}
                          alt={collection.title}
                          width={800}
                          height={400}
                          className="w-full h-full photo-crop group-hover:scale-105 transition-transform duration-500"
                          unoptimized
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <svg
                            xmlns="http://www.w3.org/2000/svg"
                            width="48"
                            height="48"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            className="text-muted-foreground"
                          >
                            <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                            <circle cx="8.5" cy="8.5" r="1.5" />
                            <polyline points="21 15 16 10 5 21" />
                          </svg>
                        </div>
                      )}
                    </div>

                    {/* Collection info */}
                    <div className="p-4">
                      <h3 className="text-foreground font-serif text-lg group-hover:text-primary transition-colors text-balance">
                        {collection.title}
                      </h3>
                      <div className="flex items-center gap-3 mt-1.5">
                        {collection.date && (
                          <span className="text-muted-foreground text-xs">
                            {new Date(collection.date).toLocaleDateString("en-US", {
                              month: "long",
                              year: "numeric",
                            })}
                          </span>
                        )}
                        <span className="text-muted-foreground text-xs">
                          {photoCount} {photoCount === 1 ? "photo" : "photos"}
                        </span>
                      </div>
                      {collection.description && (
                        <p className="text-muted-foreground text-sm mt-2 line-clamp-2 text-pretty">
                          {collection.description}
                        </p>
                      )}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* All photos */}
      <section className="mt-12">
        <h2 className="text-xs font-sans font-semibold tracking-[3px] text-primary uppercase">
          All Photos
        </h2>
        {allPhotos.length > 0 ? (
          <AlbumPhotoGrid photos={allPhotos} />
        ) : (
          <p className="text-muted-foreground text-sm mt-8">
            No photos yet. Check back soon.
          </p>
        )}
      </section>

      {memories.length > 0 && (
        <section id="memories" className="mt-12">
          <h2 className="text-xs font-sans font-semibold tracking-[3px] text-primary uppercase">
            Memories
          </h2>
          <Memories memories={memories} />
        </section>
      )}
    </div>
  );
}
