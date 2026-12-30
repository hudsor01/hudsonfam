"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import Lightbox from "@/components/public/lightbox";
import { GENERIC_ALT } from "@/lib/alt-text-config";
import { cn } from "@/lib/utils";

import type { PublicPhoto } from "@/lib/public-photo";

interface AlbumPhotoGridProps {
  photos: PublicPhoto[];
  /** Skip thumbnails already shown elsewhere; the viewer still has every photo. */
  from?: number;
  className?: string;
}

export default function AlbumPhotoGrid({ photos, from = 0, className }: AlbumPhotoGridProps) {
  // WR-B04: open and index are separate, so closing keeps the current photo
  // in the dialog for its exit animation instead of flashing photo 1.
  const [lightboxIndex, setLightboxIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  // One dialog serves every thumbnail, so remember the opener and hand focus
  // back to it on close (UI-SPEC Surface 3).
  const openerRef = useRef<HTMLButtonElement | null>(null);

  return (
    <>
      <div
        className={cn(
          "max-sm:flex max-sm:overflow-x-auto max-sm:snap-x max-sm:snap-mandatory max-sm:gap-3 max-sm:-mx-5 max-sm:px-5 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 mt-8",
          className,
        )}
      >
        {photos.slice(from).map((photo, i) => {
          const index = from + i;
          return (
          // WR-B06: no aria-label, which would replace the image alt. The
          // name comes from the content: the position, then the alt.
          <button
            key={photo.id}
            type="button"
            onClick={(e) => {
              openerRef.current = e.currentTarget;
              setLightboxIndex(index);
              setLightboxOpen(true);
            }}
            className="@container perspective-midrange max-sm:snap-center max-sm:shrink-0 max-sm:w-[80vw] group relative aspect-square overflow-hidden rounded-lg bg-background border border-border hover:border-primary/40 focus-visible:ring-2 focus-visible:ring-ring transition-colors cursor-pointer"
          >
            <span className="sr-only">{`Photo ${index + 1} of ${photos.length}:`}</span>
            <Image
              src={`/api/images/${photo.id}?size=thumbnail`}
              alt={photo.alt ?? GENERIC_ALT}
              width={400}
              height={300}
              className="w-full h-full photo-crop group-hover:scale-105 group-hover:rotate-y-1 hover:brightness-110 hover:saturate-110 transition-all duration-500"
              loading="lazy"
              unoptimized
            />
          </button>
          );
        })}
      </div>

      <Lightbox
        photos={photos}
        index={lightboxIndex}
        onIndexChange={setLightboxIndex}
        open={lightboxOpen}
        onOpenChange={setLightboxOpen}
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          openerRef.current?.focus();
        }}
      />
    </>
  );
}
