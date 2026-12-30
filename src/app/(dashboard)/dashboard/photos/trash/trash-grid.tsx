"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { RotateCcw, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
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
import { emptyTrash, purgePhoto, restorePhoto } from "@/lib/trash-actions";
import { actionErrorMessage, ACTION_FALLBACK_MESSAGE } from "@/lib/action-result";
import {
  daysLeftLabel,
  deletePermanentlyBody,
  emptyTrashBody,
  emptyTrashPartialMessage,
} from "@/lib/trash-copy";
import { cn } from "@/lib/utils";

// DATA-06 / D-08, D-09 (UI-SPEC Surface 1): the owner's Trash. Restore has no
// confirm; Delete permanently and Empty Trash confirm in an AlertDialog that
// stays open while the action runs. Nothing is removed optimistically: a card
// leaves only when router.refresh() brings the new server list, so a failed
// action never shows a card that "came back".

export interface TrashItem {
  id: string;
  /** caption || title || "photo": used in the per-card accessible names. */
  name: string;
  /** caption || title || "Deleted photo": the thumbnail alt text. */
  alt: string;
  deletedAtIso: string;
  /** `Deleted {Mon D, YYYY}`, formatted on the server. */
  deletedLabel: string;
  daysLeft: number;
}

interface TrashGridProps {
  items: TrashItem[];
  /** Photos in the whole Trash (every page), for the Empty Trash dialog. */
  total: number;
}

/** Days left at or below this get the destructive badge. */
const URGENT_DAYS = 3;

type Outcome = { ok: true } | { ok: false; error: string | null };

/** Run a server action; a throw becomes a failure with no code (fixed fallback copy). */
async function settle<T extends { ok: boolean }>(run: () => Promise<T>): Promise<T | Outcome> {
  try {
    return await run();
  } catch {
    return { ok: false, error: null };
  }
}

function errorCopy(result: { ok: boolean; error?: string | null }): string {
  return actionErrorMessage(result.error, ACTION_FALLBACK_MESSAGE);
}

export function TrashGrid({ items, total }: TrashGridProps) {
  const router = useRouter();
  const rootRef = useRef<HTMLDivElement>(null);
  // Index of the card that just left, set on a successful action and applied
  // once the refreshed list arrives (the removed card's buttons are gone, so
  // Radix cannot return focus to them).
  const focusTarget = useRef<number | null>(null);
  const [emptyOpen, setEmptyOpen] = useState(false);
  const [emptying, startEmpty] = useTransition();

  useEffect(() => {
    const target = focusTarget.current;
    const root = rootRef.current;
    if (target === null || !root) return;
    focusTarget.current = null;
    if (items.length === 0) {
      root.querySelector<HTMLElement>("[data-trash-back]")?.focus();
      return;
    }
    const restoreButtons = root.querySelectorAll<HTMLElement>("[data-trash-restore]");
    restoreButtons[Math.min(target, restoreButtons.length - 1)]?.focus();
  }, [items]);

  function markRemoved(index: number) {
    focusTarget.current = index;
  }

  function runEmptyTrash() {
    startEmpty(async () => {
      const result = await settle(() => emptyTrash());
      setEmptyOpen(false);
      if (!result.ok) {
        toast.error(errorCopy(result));
        return;
      }
      const { purged, remaining } = result as { ok: true; purged: number; remaining: number };
      if (remaining > 0) {
        toast.error(emptyTrashPartialMessage(purged, remaining));
      } else {
        toast.success("Trash emptied");
        markRemoved(0);
      }
      startEmpty(() => router.refresh());
    });
  }

  return (
    <div ref={rootRef}>
      {total > 0 && (
        <div className="flex gap-3 mt-4 mb-6">
          <AlertDialog
            open={emptyOpen}
            onOpenChange={(open) => {
              if (!emptying) setEmptyOpen(open);
            }}
          >
            <AlertDialogTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="gap-2 text-destructive hover:bg-destructive/10 hover:text-destructive"
              >
                <Trash2 />
                Empty Trash
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Empty Trash?</AlertDialogTitle>
                <AlertDialogDescription>{emptyTrashBody(total)}</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={emptying}>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  onClick={(e) => {
                    e.preventDefault();
                    void runEmptyTrash();
                  }}
                  disabled={emptying}
                >
                  {emptying ? "Emptying..." : "Empty Trash"}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      )}

      {items.length === 0 ? (
        <Card padding="lg" className="text-center">
          <p className="text-sm text-foreground">Trash is empty.</p>
          <p className="text-sm text-muted-foreground mt-1">
            Deleted photos stay here for 30 days, then they&apos;re removed for good.
          </p>
          <div className="mt-4">
            <Button variant="outline" size="sm" asChild>
              <Link href="/dashboard/photos" data-trash-back="">
                Back to Photos
              </Link>
            </Button>
          </div>
        </Card>
      ) : (
        <ul
          aria-label="Photos in Trash"
          className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3"
        >
          {items.map((item, index) => (
            <TrashCard
              key={item.id}
              item={item}
              onRemoved={() => markRemoved(index)}
              onRefresh={() => router.refresh()}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

interface TrashCardProps {
  item: TrashItem;
  onRemoved: () => void;
  onRefresh: () => void;
}

function TrashCard({ item, onRemoved, onRefresh }: TrashCardProps) {
  const [restoring, startRestore] = useTransition();
  const [deleting, startDelete] = useTransition();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const busy = restoring || deleting;

  function runRestore() {
    startRestore(async () => {
      const result = await settle(() => restorePhoto(item.id));
      if (!result.ok) {
        toast.error(errorCopy(result));
        return;
      }
      toast.success("Photo restored");
      onRemoved();
      // Inside the transition, so the card stays pending until the refreshed
      // list (without it) renders.
      startRestore(onRefresh);
    });
  }

  function runDelete() {
    startDelete(async () => {
      const result = await settle(() => purgePhoto(item.id));
      setDeleteOpen(false);
      if (!result.ok) {
        toast.error(errorCopy(result));
        return;
      }
      toast.success("Photo deleted permanently");
      onRemoved();
      startDelete(onRefresh);
    });
  }

  return (
    <li
      aria-busy={busy || undefined}
      className={cn(
        "bg-card border border-border rounded-lg overflow-hidden flex flex-col transition-opacity",
        busy && "opacity-60",
      )}
    >
      <div className="@container aspect-square overflow-hidden">
        <Image
          src={`/api/images/${item.id}?size=thumbnail`}
          alt={item.alt}
          width={400}
          height={400}
          className="h-full w-full photo-crop"
          loading="lazy"
          unoptimized
        />
      </div>
      <div className="p-3 flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <time dateTime={item.deletedAtIso} className="text-xs text-muted-foreground">
            {item.deletedLabel}
          </time>
          <Badge variant={item.daysLeft <= URGENT_DAYS ? "destructive" : "default"}>
            {daysLeftLabel(item.daysLeft)}
          </Badge>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="flex-1 gap-2"
            aria-label={restoring ? `Restoring ${item.name}` : `Restore ${item.name}`}
            disabled={busy}
            onClick={runRestore}
            data-trash-restore=""
          >
            <RotateCcw />
            {restoring ? "Restoring..." : "Restore"}
          </Button>
          <AlertDialog
            open={deleteOpen}
            onOpenChange={(open) => {
              if (!deleting) setDeleteOpen(open);
            }}
          >
            <Tooltip>
              <TooltipTrigger asChild>
                <AlertDialogTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Delete ${item.name} permanently`}
                    className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                    disabled={busy}
                  >
                    <Trash2 />
                  </Button>
                </AlertDialogTrigger>
              </TooltipTrigger>
              <TooltipContent>Delete permanently</TooltipContent>
            </Tooltip>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete this photo permanently?</AlertDialogTitle>
                <AlertDialogDescription>{deletePermanentlyBody(item.daysLeft)}</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  onClick={(e) => {
                    e.preventDefault();
                    void runDelete();
                  }}
                  disabled={deleting}
                >
                  {deleting ? "Deleting..." : "Delete permanently"}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>
    </li>
  );
}
