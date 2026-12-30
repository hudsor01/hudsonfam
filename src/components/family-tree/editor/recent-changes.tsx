"use client";

import { useRef, useTransition, type RefObject } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useReturnFocus } from "@/hooks/use-return-focus";
import { ACTION_FALLBACK_MESSAGE } from "@/lib/action-result";
import { undoChange } from "@/lib/family-tree/actions";
import type { RecentChange } from "@/lib/family-tree/store";

export default function RecentChanges({
  changes,
  open,
  buttonRef,
  treeRef,
  onOpenChange,
  onSelect,
}: {
  changes: RecentChange[];
  open: boolean;
  /** The button that opens this. */
  buttonRef: RefObject<HTMLButtonElement | null>;
  /** The whole tree, with the panel of whoever is picked here. */
  treeRef: RefObject<HTMLElement | null>;
  onOpenChange: (open: boolean) => void;
  onSelect: (id: string) => void;
}) {
  const [pending, startTransition] = useTransition();
  const returnFocus = useReturnFocus(buttonRef);
  const picked = useRef(false);

  function undo(id: string) {
    startTransition(async () => {
      try {
        const result = await undoChange(id);
        if (result.ok) toast.success("Change undone");
        else toast.error(result.message);
      } catch {
        toast.error(ACTION_FALLBACK_MESSAGE);
      }
    });
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        className="gap-0"
        {...returnFocus}
        onCloseAutoFocus={(e) => {
          if (!picked.current) return returnFocus.onCloseAutoFocus(e);
          picked.current = false;
          e.preventDefault();
          treeRef.current?.querySelector("aside")?.focus({ preventScroll: true });
        }}
      >
        <SheetHeader className="border-b border-border">
          <SheetTitle>Recent changes</SheetTitle>
          <SheetDescription>
            {changes.length === 0
              ? "Nothing changed yet. Each edit is listed here and can be undone."
              : "Only you can see this. Undoing an edit puts everyone in it back as they were."}
          </SheetDescription>
        </SheetHeader>
        <ul className="min-h-0 flex-1 divide-y divide-border overflow-y-auto">
          {changes.map((c) => (
            <li key={c.changeId} className="flex items-center gap-3 px-4 py-2.5 text-sm">
              <div className="min-w-0 flex-1">
                <p className="break-words text-foreground">
                  {c.action}{" "}
                  {c.inTree ? (
                    <button
                      type="button"
                      onClick={() => {
                        picked.current = true;
                        onSelect(c.id);
                      }}
                      className="font-medium underline underline-offset-2 hover:text-primary"
                    >
                      {c.name}
                    </button>
                  ) : (
                    <span className="font-medium">{c.name}</span>
                  )}
                  {c.details && <span className="text-muted-foreground">: {c.details}</span>}
                </p>
                <p className="text-xs text-muted-foreground">{c.when}</p>
              </div>
              {c.canUndo && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={pending}
                  onClick={() => undo(c.changeId)}
                  aria-label={`Undo: ${c.action} ${c.name}`}
                >
                  Undo
                </Button>
              )}
            </li>
          ))}
        </ul>
      </SheetContent>
    </Sheet>
  );
}
