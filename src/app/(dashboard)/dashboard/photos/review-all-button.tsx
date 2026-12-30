"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { ALT_COPY } from "@/lib/alt-text-config";
import type { AltReviewPhoto } from "@/lib/alt-text-state";
import { ReviewForm } from "./alt-text-review";

export interface ReviewItem {
  photoId: string;
  review: AltReviewPhoto;
}

/** Goes through every photo that needs review without going back to the list. */
export function ReviewAllButton({ items }: { items: ReviewItem[] }) {
  const router = useRouter();
  const contentRef = useRef<HTMLDivElement>(null);
  // The list as it was at the start: saving must not shift what comes next.
  const [turn, setTurn] = useState<ReviewItem[]>([]);
  const [at, setAt] = useState(0);
  const [saved, setSaved] = useState(0);
  const [open, setOpen] = useState(false);
  const [requeued, setRequeued] = useState<ReadonlySet<string>>(new Set());
  const current = turn[at];

  function start() {
    setTurn(items);
    setAt(0);
    setSaved(0);
    setOpen(true);
  }

  // The page is refreshed once, at the end, not after each photo.
  function finish(total: number) {
    setOpen(false);
    if (total === 0) return;
    toast.success(ALT_COPY.reviewAllDone(total));
    router.refresh();
  }

  function next(total: number) {
    if (at + 1 >= turn.length) return finish(total);
    setAt(at + 1);
    // Back to the top, where the next photo and its place in the list are.
    contentRef.current?.scrollTo({ top: 0 });
    contentRef.current?.focus();
  }

  return (
    <>
      <Button type="button" size="sm" className="gap-2" onClick={start}>
        <Sparkles className="size-4" aria-hidden="true" />
        {ALT_COPY.reviewAll}
      </Button>
      <Dialog open={open} onOpenChange={(o) => !o && finish(saved)}>
        <DialogContent
          ref={contentRef}
          className="sm:max-w-lg max-h-[90dvh] overflow-y-auto outline-none"
          // The photo first, not the text box: on a phone the keyboard hides it.
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            contentRef.current?.focus();
          }}
        >
          {current && (
            <ReviewForm
              key={current.photoId}
              photoId={current.photoId}
              review={current.review}
              queued={requeued.has(current.photoId)}
              onQueued={() => setRequeued((s) => new Set(s).add(current.photoId))}
              onClose={() => finish(saved)}
              onSaved={() => {
                setSaved(saved + 1);
                next(saved + 1);
              }}
              inTurn={{
                progress: ALT_COPY.reviewProgress(at + 1, turn.length),
                onSkip: () => next(saved),
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
