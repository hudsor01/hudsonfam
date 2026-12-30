import Image from "next/image";
import Link from "next/link";

import { GENERIC_ALT } from "@/lib/alt-text-config";
import type { PublicPhoto } from "@/lib/public-photo";

interface PhotoGridPreviewProps {
  photos: PublicPhoto[];
}

// WR-B08 (WCAG 2.4.4): the whole grid is one link, so it gets an explicit name
// that says where it goes instead of up to nine concatenated photo alts.
const PHOTO_PREVIEW_LINK_LABEL = "View all photos";

export function PhotoGridPreview({ photos }: PhotoGridPreviewProps) {
  return (
    <Link href="/photos" aria-label={PHOTO_PREVIEW_LINK_LABEL} className="block group">
      <div className="grid grid-cols-3 gap-1.5">
        {photos.map((photo) => (
          <div
            key={photo.id}
            className="@container aspect-square rounded-md overflow-hidden bg-background"
          >
            <Image
              src={`/api/images/${photo.id}?size=thumbnail`}
              alt={photo.alt ?? GENERIC_ALT}
              width={400}
              height={400}
              className="w-full h-full photo-crop transition-opacity duration-200 group-hover:opacity-80"
              unoptimized
            />
          </div>
        ))}
      </div>
    </Link>
  );
}
