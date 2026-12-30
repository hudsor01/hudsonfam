"use client";

import { useState, useTransition } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { PersonOption } from "@/components/family-tree/editor/parent-picker";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { ACTION_FALLBACK_MESSAGE, actionErrorMessage, type ActionResult } from "@/lib/action-result";
import { deletePhoto } from "@/lib/dashboard-actions";
import type { PhotoDetailsValues } from "@/lib/photo-details";
import { approvePhotos } from "@/lib/shared-actions";
import { PhotoDetails } from "../photos/photo-details";
import { focusTop } from "./focus-top";
import { GoesTo, type AlbumOption } from "./goes-to";

export interface WaitingPhoto {
  id: string;
  /** As the sender wrote them: what "Approve all" puts on the site. */
  details: PhotoDetailsValues;
  /** What the review form starts from. */
  initial: PhotoDetailsValues;
  suggestion: string | null;
}

interface PhotosCardProps {
  name: string;
  photos: WaitingPhoto[];
  albums: AlbumOption[];
  people: PersonOption[];
}

/** The photos one signed-in relative has waiting. */
export function PhotosCard({ name, photos, albums, people }: PhotosCardProps) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [open, setOpen] = useState(false);
  const [goesTo, setGoesTo] = useState("photos");

  const run = (action: () => Promise<ActionResult>, done: string) =>
    start(async () => {
      try {
        const result = await action();
        if (result.ok) {
          toast.success(done);
          setOpen(false);
          focusTop();
        } else {
          toast.error(
            result.error === "CONCURRENT_CHANGE"
              ? "These photos changed while you had them open. Look at them again, then approve."
              : actionErrorMessage(result.error, ACTION_FALLBACK_MESSAGE),
          );
        }
        router.refresh();
      } catch {
        toast.error(ACTION_FALLBACK_MESSAGE);
      }
    });

  return (
    <li className="rounded-lg border border-border bg-card p-4" aria-busy={busy || undefined}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h3 className="font-sans text-base font-medium text-foreground break-words">{name}</h3>
        <p className="text-xs text-muted-foreground">
          {photos.length === 1 ? "1 photo" : `${photos.length} photos`}
        </p>
      </div>
      <ul className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-3">
        {photos.map(({ id, details, initial, suggestion }, i) => {
          const photoName = `photo ${i + 1} from ${name}`;
          const { caption, date, place } = details;
          const words = [caption, details.people.map((p) => p.name).join(", "), date, place].filter(Boolean);
          return (
            <li key={id} className="flex flex-col">
              <a href={`/api/images/${id}?size=original`} target="_blank" rel="noopener">
                <Image
                  src={`/api/images/${id}?size=thumbnail`}
                  alt={`Photo ${i + 1} from ${name}, opens full size`}
                  width={400}
                  height={400}
                  unoptimized
                  className="aspect-square w-full rounded-md bg-muted object-contain"
                />
              </a>
              <p className="my-2 break-words text-sm text-muted-foreground">
                {words.length > 0 ? words.join(" \u00b7 ") : "Nothing written about it"}
              </p>
              <div className="mt-auto grid gap-2">
                <PhotoDetails
                  mode="approve"
                  photoId={id}
                  photoName={photoName}
                  initial={initial}
                  saved={words.length > 0}
                  suggestion={suggestion}
                  people={people}
                  albums={albums}
                />
                <Button
                  variant="outline"
                  className="h-11 w-full"
                  disabled={busy}
                  aria-label={`Decline ${photoName}`}
                  onClick={() => run(() => deletePhoto(id), "Declined. It stays in the photo Trash for 30 days.")}
                >
                  Decline
                </Button>
              </div>
            </li>
          );
        })}
      </ul>

      {photos.length > 1 && (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button variant="outline" className="mt-4 h-11" disabled={busy}>
              Approve all {photos.length}
              <span className="sr-only"> from {name}</span>
            </Button>
          </DialogTrigger>
          <DialogContent
            onCloseAutoFocus={(e) => {
              if (document.activeElement?.id === "shared-top") e.preventDefault();
            }}
          >
            <DialogHeader>
              <DialogTitle>
                Approve all {photos.length} photos from {name}?
              </DialogTitle>
              <DialogDescription>
                They appear on the site at once, with the words you see under each one.
              </DialogDescription>
            </DialogHeader>
            <GoesTo id={`goes-to-${photos[0].id}`} value={goesTo} onChange={setGoesTo} albums={albums} />
            <DialogFooter className="gap-2">
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button
                type="button"
                disabled={busy}
                onClick={() =>
                  run(
                    () => approvePhotos(photos.map(({ id, details }) => ({ id, details })), goesTo),
                    `Approved. All ${photos.length} are on the site now.`,
                  )
                }
              >
                {busy ? "Approving..." : "Approve all"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </li>
  );
}
