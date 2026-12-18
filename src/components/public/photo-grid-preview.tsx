import Image from "next/image";
import Link from "next/link";

import { GENERIC_ALT } from "@/lib/alt-text-config";
import type { PublicPhoto } from "@/lib/public-photo";

interface PhotoGridPreviewProps {
  photos: PublicPhoto[];
}

export function PhotoGridPreview({ photos }: PhotoGridPreviewProps) {
  return (
    <Link href="/photos" className="block group">
      <div className="grid grid-cols-3 gap-1.5">
        {photos.map((photo) => (
          <div
            key={photo.id}
            className="aspect-square rounded-md overflow-hidden bg-background"
          >
            <Image
              src={`/api/images/${photo.id}?size=thumbnail`}
              alt={photo.alt ?? GENERIC_ALT}
              width={400}
              height={400}
              className="w-full h-full object-cover transition-opacity duration-200 group-hover:opacity-80"
              unoptimized
            />
          </div>
        ))}
      </div>
    </Link>
  );
}
