"use client";

import { ChevronLeft, ChevronRight, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { GENERIC_ALT } from "@/lib/alt-text-config";
import { personHref } from "@/lib/family-tree/tree";
import type { PhotoStory, PublicPhoto } from "@/lib/public-photo";
import { cn } from "@/lib/utils";

interface LightboxProps {
  photos: PublicPhoto[];
  index: number;
  onIndexChange: (index: number) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called on close so the grid can put focus back on the opening thumbnail. */
  onCloseAutoFocus?: (event: Event) => void;
  /** Set on the family tree page, where opening someone needs no page load. */
  onSelectPerson?: (id: string) => void;
}

const CONTROL_CLASS =
  "size-11 text-overlay-foreground hover:bg-overlay-foreground/10 focus-visible:ring-2 focus-visible:ring-ring";

// WR-B03: the ends use aria-disabled, never `disabled`. A focused button that
// becomes disabled loses focus to <body>, which stops the arrow keys (the
// handler sits on the dialog content) and lets Tab leave the focus trap.
const END_CLASS =
  "aria-disabled:opacity-50 aria-disabled:cursor-default aria-disabled:hover:bg-transparent";

const MIN_SWIPE_DISTANCE = 50;

export default function Lightbox({
  photos,
  index,
  onIndexChange,
  open,
  onOpenChange,
  onCloseAutoFocus,
  onSelectPerson,
}: LightboxProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [touchStart, setTouchStart] = useState<number | null>(null);
  const [touchEnd, setTouchEnd] = useState<number | null>(null);

  const photo = photos[index];
  const hasPrev = index > 0;
  const hasNext = index < photos.length - 1;

  function goNext() {
    if (hasNext) onIndexChange(index + 1);
  }

  function goPrev() {
    if (hasPrev) onIndexChange(index - 1);
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowLeft") goPrev();
    else if (e.key === "ArrowRight") goNext();
  }

  // IN-B07: the content fills the viewport, so Radix has no outside area to
  // dismiss on. A click on the scrim itself (or the empty stage around the
  // image) closes, as the old lightbox did; the image, counter and controls
  // do not.
  function handleBackdropClick(e: React.MouseEvent) {
    if (e.target === e.currentTarget || e.target === stageRef.current) onOpenChange(false);
  }

  function handleTouchStart(e: React.TouchEvent) {
    setTouchEnd(null);
    setTouchStart(e.targetTouches[0].clientX);
  }

  function handleTouchMove(e: React.TouchEvent) {
    setTouchEnd(e.targetTouches[0].clientX);
  }

  function handleTouchEnd() {
    if (touchStart === null || touchEnd === null) return;
    const distance = touchStart - touchEnd;
    if (Math.abs(distance) >= MIN_SWIPE_DISTANCE) {
      if (distance > 0) goNext();
      else goPrev();
    }
    setTouchStart(null);
    setTouchEnd(null);
  }

  if (!photo) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          closeRef.current?.focus();
        }}
        onCloseAutoFocus={onCloseAutoFocus}
        onKeyDown={handleKeyDown}
        onClick={handleBackdropClick}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className="fixed inset-0 h-dvh w-screen max-w-none sm:max-w-none translate-x-0 translate-y-0 top-0 left-0 rounded-none border-0 bg-overlay/95 p-0 text-overlay-foreground motion-reduce:animate-none motion-reduce:transition-none flex items-center justify-center"
      >
        <DialogTitle className="sr-only">Photo viewer</DialogTitle>
        <DialogDescription className="sr-only">
          {`Photo ${index + 1} of ${photos.length}. Use the left and right arrow keys to move between photos.`}
        </DialogDescription>

        <Button
          ref={closeRef}
          type="button"
          variant="ghost"
          size="icon"
          className={`absolute top-4 right-4 z-10 ${CONTROL_CLASS}`}
          aria-label="Close photo viewer"
          onClick={() => onOpenChange(false)}
        >
          <X aria-hidden="true" />
        </Button>

        <Button
          type="button"
          variant="ghost"
          size="icon"
          className={`absolute left-4 top-1/2 -translate-y-1/2 z-10 ${CONTROL_CLASS} ${END_CLASS}`}
          aria-label="Previous photo"
          aria-disabled={hasPrev ? undefined : true}
          onClick={goPrev}
        >
          <ChevronLeft aria-hidden="true" />
        </Button>

        <Button
          type="button"
          variant="ghost"
          size="icon"
          className={`absolute right-4 top-1/2 -translate-y-1/2 z-10 ${CONTROL_CLASS} ${END_CLASS}`}
          aria-label="Next photo"
          aria-disabled={hasNext ? undefined : true}
          onClick={goNext}
        >
          <ChevronRight aria-hidden="true" />
        </Button>

        <div ref={stageRef} className="max-w-[90vw] max-h-[85vh] flex flex-col items-center">
          <Image
            src={`/api/images/${photo.id}?size=medium`}
            alt={photo.alt ?? GENERIC_ALT}
            width={1200}
            height={800}
            sizes="100vw"
            // Room for the words below it, on a phone held sideways too.
            className={cn("max-w-full object-contain rounded", photo.story ? "max-h-[55dvh]" : "max-h-[75vh]")}
            draggable={false}
            unoptimized
          />

          {photo.story && (
            <Story
              key={photo.id}
              story={photo.story}
              onPerson={(e, id) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey) return; // opening a new tab
                if (onSelectPerson) {
                  e.preventDefault();
                  onSelectPerson(id);
                }
                onOpenChange(false);
              }}
            />
          )}

          <p
            role="status"
            aria-live="polite"
            className="text-xs text-overlay-foreground/80 mt-3"
          >
            {index + 1} of {photos.length}
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** What the owner wrote about the photo. Nothing is shown for what they left out. */
function Story({
  story: { caption, date, place, people },
  onPerson,
}: {
  story: PhotoStory;
  onPerson: (e: React.MouseEvent, id: string) => void;
}) {
  const whenWhere = [date, place].filter(Boolean).join(" \u00b7 ");
  return (
    <div
      data-slot="photo-story"
      className="mt-3 max-h-[24dvh] w-full max-w-xl overflow-y-auto text-center text-overlay-foreground wrap-anywhere"
    >
      {caption && <p className="text-base leading-relaxed whitespace-pre-line">{caption}</p>}
      {whenWhere && <p className="mt-1 text-sm text-overlay-foreground/80">{whenWhere}</p>}
      {people && (
        <div className="mt-1 flex flex-wrap items-center justify-center gap-x-3 text-sm">
          <span className="text-overlay-foreground/80">In this photo:</span>
          <ul className="contents">
            {people.map((p, i) => (
              <li key={i}>
                {p.id ? (
                  <Link
                    href={personHref(p.id)}
                    prefetch={false}
                    onClick={(e) => onPerson(e, p.id!)}
                    className="inline-flex min-h-11 items-center rounded-sm underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {p.name}
                  </Link>
                ) : (
                  <span className="inline-flex min-h-11 items-center">{p.name}</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
