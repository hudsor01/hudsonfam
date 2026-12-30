"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import Lightbox from "@/components/public/lightbox";
import { GENERIC_ALT } from "@/lib/alt-text-config";
import type { PublicPhoto } from "@/lib/public-photo";

/** The first photo, filling its frame. It opens the viewer on all of them. */
export function MemorialPortrait({ photos }: { photos: PublicPhoto[] }) {
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(false);
  const openerRef = useRef<HTMLButtonElement>(null);
  const [portrait] = photos;

  return (
    <>
      <button
        ref={openerRef}
        type="button"
        onClick={() => {
          setIndex(0);
          setOpen(true);
        }}
        className="group absolute inset-0 cursor-pointer outline-none"
      >
        <span className="sr-only">Open full size:</span>
        <Image
          src={`/api/images/${portrait.id}?size=medium`}
          alt={portrait.alt ?? GENERIC_ALT}
          fill
          preload
          unoptimized
          sizes="(min-width: 1024px) 380px, (min-width: 640px) 300px, 320px"
          className="object-cover"
        />
        <span
          aria-hidden="true"
          className="absolute inset-0 rounded-2xl ring-inset ring-ring group-focus-visible:ring-4"
        />
      </button>
      <Lightbox
        photos={photos}
        index={index}
        onIndexChange={setIndex}
        open={open}
        onOpenChange={setOpen}
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          openerRef.current?.focus();
        }}
      />
    </>
  );
}
