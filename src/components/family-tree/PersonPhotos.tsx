"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import Lightbox from "@/components/public/lightbox";
import { GENERIC_ALT } from "@/lib/alt-text-config";
import type { PublicPhoto } from "@/lib/public-photo";

/** The photos someone is in, in their family tree entry. */
export default function PersonPhotos({
  photos,
  onSelect,
}: {
  photos: PublicPhoto[];
  /** Opens someone else in the photo without leaving the tree. */
  onSelect: (id: string) => void;
}) {
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(false);
  const openerRef = useRef<HTMLButtonElement | null>(null);

  return (
    <section>
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Photos</h3>
      <ul className="grid grid-cols-3 gap-2">
        {photos.map((photo, i) => (
          <li key={photo.id}>
            <button
              type="button"
              onClick={(e) => {
                openerRef.current = e.currentTarget;
                setIndex(i);
                setOpen(true);
              }}
              className="@container block aspect-square w-full overflow-hidden rounded-md border border-line outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="sr-only">{`Photo ${i + 1} of ${photos.length}:`}</span>
              <Image
                src={`/api/images/${photo.id}?size=thumbnail`}
                alt={photo.alt ?? GENERIC_ALT}
                width={240}
                height={240}
                className="size-full photo-crop"
                loading="lazy"
                unoptimized
              />
            </button>
          </li>
        ))}
      </ul>
      <Lightbox
        photos={photos}
        index={index}
        onIndexChange={setIndex}
        open={open}
        onOpenChange={setOpen}
        onSelectPerson={onSelect}
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          openerRef.current?.focus();
        }}
      />
    </section>
  );
}
