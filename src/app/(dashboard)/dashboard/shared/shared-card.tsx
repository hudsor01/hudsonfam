"use client";

import { useTransition } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { PersonOption } from "@/components/family-tree/editor/parent-picker";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { ACTION_FALLBACK_MESSAGE, actionErrorMessage, type ActionResult } from "@/lib/action-result";
import { eraseShared, removeShared, restoreShared } from "@/lib/shared-actions";
import type { ReviewValues } from "@/lib/shared-item";
import { focusTop } from "./focus-top";
import type { AlbumOption } from "./goes-to";
import { ReviewDialog } from "./review-dialog";

export interface SharedCardItem {
  id: string;
  state: "waiting" | "live" | "trash";
  name: string;
  about: string;
  memory: string | null;
  /** Who, when and where, as sent. */
  details: string[];
  when: string;
  photoIds: string[];
  review: ReviewValues;
}

interface SharedCardProps {
  item: SharedCardItem;
  albums: AlbumOption[];
  people: PersonOption[];
}

export function SharedCard({ item, albums, people }: SharedCardProps) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const { id, state, name } = item;

  const run = (action: (id: string) => Promise<ActionResult>, done: string) =>
    start(async () => {
      try {
        const result = await action(id);
        if (!result.ok) {
          toast.error(actionErrorMessage(result.error, ACTION_FALLBACK_MESSAGE));
          return;
        }
        toast.success(done);
        focusTop();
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
          {item.about} &middot; {item.when}
        </p>
      </div>
      {item.photoIds.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2">
          {item.photoIds.map((photoId, i) => (
            <li key={photoId}>
              <a href={`/api/images/${photoId}?size=original`} target="_blank" rel="noopener" className="@container block size-28">
                <Image
                  src={`/api/images/${photoId}?size=thumbnail`}
                  alt={`Photo ${i + 1} from ${name}, opens full size`}
                  width={112}
                  height={112}
                  unoptimized
                  className="size-28 rounded-md bg-muted photo-crop"
                />
              </a>
            </li>
          ))}
        </ul>
      )}
      {item.memory && (
        <p className="mt-3 max-h-60 overflow-y-auto whitespace-pre-line break-words text-sm leading-relaxed text-foreground">
          {item.memory}
        </p>
      )}
      {item.details.length > 0 && (
        <p className="mt-3 break-words text-sm text-muted-foreground">{item.details.join(" · ")}</p>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        {state === "trash" ? (
          <>
            <Button
              variant="outline"
              disabled={busy}
              aria-label={`Put back what ${name} sent`}
              onClick={() => run(restoreShared, "Back in the waiting list")}
            >
              Put back
            </Button>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  variant="ghost"
                  disabled={busy}
                  aria-label={`Erase what ${name} sent`}
                  className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                >
                  Erase now
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Erase what {name} sent?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Its words and photos will be gone for good. This can&rsquo;t be undone.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={() => run(eraseShared, "Erased")}>Erase</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </>
        ) : (
          <>
            <ReviewDialog item={item} albums={albums} people={people} disabled={busy} />
            <Button
              variant="outline"
              disabled={busy}
              aria-label={state === "live" ? `Take down the memory from ${name}` : `Decline what ${name} sent`}
              onClick={() =>
                run(
                  removeShared,
                  state === "live" ? "Taken down. It stays in the Trash for 30 days." : "Declined. It stays in the Trash for 30 days.",
                )
              }
            >
              {state === "live" ? "Take down" : "Decline"}
            </Button>
          </>
        )}
      </div>
    </li>
  );
}
