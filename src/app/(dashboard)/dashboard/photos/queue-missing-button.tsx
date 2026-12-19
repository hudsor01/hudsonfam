"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { ACTION_FALLBACK_MESSAGE, actionErrorMessage } from "@/lib/action-result";
import { ALT_COPY } from "@/lib/alt-text-config";
import { queueMissingAltText } from "@/lib/photo-alt-actions";
import { cn } from "@/lib/utils";

/** Owner/admin bulk control: queue every live photo that has no suggestion and no request. */
export function QueueMissingButton({ count }: { count: number }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [tipOpen, setTipOpen] = useState(false);

  function handleClick() {
    startTransition(async () => {
      try {
        const result = await queueMissingAltText();
        if (!result.ok) {
          toast.error(actionErrorMessage(result.error, ACTION_FALLBACK_MESSAGE));
          return;
        }
        toast.success(
          result.queued > 0 ? ALT_COPY.queuedToast(result.queued) : ALT_COPY.nothingToQueue,
        );
        router.refresh();
      } catch {
        toast.error(ACTION_FALLBACK_MESSAGE);
      }
    });
  }

  // WR-B05: one stable tree in every state. A successful queue always
  // re-renders with count 0, so swapping element trees would unmount the
  // focused button and drop focus to <body>. aria-disabled (not disabled)
  // keeps it focusable while pending and when empty, so focus stays on the
  // button (49-13) and the empty-state tooltip can still open.
  const empty = count === 0;
  const inactive = empty || pending;

  return (
    <>
      <TooltipProvider>
        <Tooltip open={empty && tipOpen} onOpenChange={setTipOpen}>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className={cn("gap-2", inactive && "opacity-50 cursor-default")}
              aria-disabled={inactive ? "true" : undefined}
              aria-busy={pending}
              onClick={(e) => {
                if (inactive) {
                  e.preventDefault();
                  return;
                }
                handleClick();
              }}
            >
              <Sparkles className="size-4" aria-hidden="true" />
              {pending ? ALT_COPY.queuing : ALT_COPY.queueMissing}
            </Button>
          </TooltipTrigger>
          {empty && <TooltipContent>{ALT_COPY.queueDisabledTooltip}</TooltipContent>}
        </Tooltip>
      </TooltipProvider>
      <span role="status" className="sr-only">
        {pending ? ALT_COPY.queuingLive : ""}
      </span>
    </>
  );
}
