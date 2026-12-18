"use client";

import { useTransition } from "react";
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

/** Owner/admin bulk control: queue every live photo that has no suggestion and no request. */
export function QueueMissingButton({ count }: { count: number }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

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

  if (count === 0) {
    // aria-disabled (not disabled) keeps the trigger focusable for the tooltip.
    return (
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-2 opacity-50"
              aria-disabled="true"
              onClick={(e) => e.preventDefault()}
            >
              <Sparkles className="size-4" aria-hidden="true" />
              {ALT_COPY.queueMissing}
            </Button>
          </TooltipTrigger>
          <TooltipContent>{ALT_COPY.queueDisabledTooltip}</TooltipContent>
        </Tooltip>
      </TooltipProvider>
    );
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="gap-2"
        disabled={pending}
        aria-busy={pending}
        onClick={handleClick}
      >
        <Sparkles className="size-4" aria-hidden="true" />
        {pending ? ALT_COPY.queuing : ALT_COPY.queueMissing}
      </Button>
      <span role="status" className="sr-only">
        {pending ? ALT_COPY.queuingLive : ""}
      </span>
    </>
  );
}
