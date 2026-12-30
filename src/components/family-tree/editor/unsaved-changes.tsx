"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { useRouter } from "next/navigation";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useReturnFocus } from "@/hooks/use-return-focus";

/** Asks before `go` throws away what was typed. */
export type LeaveGuard = (go: () => void) => void;

/**
 * While `active`, asks before a link, a reload or closing the tab throws away
 * what was typed.
 * Back and Forward can only be held in browsers with the Navigation API. Moves
 * within the page, such as opening someone else, go through `guardRef`.
 */
export function UnsavedChanges({
  active,
  guardRef,
  onDiscard,
}: {
  active: boolean;
  guardRef?: RefObject<LeaveGuard | null>;
  onDiscard: () => void;
}) {
  const router = useRouter();
  /** Continues to wherever the reader was going. */
  const [leave, setLeave] = useState<{ go: () => void } | null>(null);
  const leaving = useRef(false);
  const returnFocus = useReturnFocus();

  useEffect(() => {
    if (!active) return;
    // The browser shows its own message for these.
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!link || link.target === "_blank" || link.origin !== window.location.origin) return;
      e.preventDefault();
      e.stopPropagation();
      const href = link.pathname + link.search + link.hash;
      setLeave({ go: () => router.push(href) });
    };
    const history = window.navigation;
    const onNavigate = (e: NavigateEvent) => {
      if (leaving.current || e.navigationType !== "traverse" || !e.cancelable) return;
      const { key } = e.destination;
      e.preventDefault();
      setLeave({ go: () => void history.traverseTo(key) });
    };
    leaving.current = false;
    if (guardRef) guardRef.current = (go) => setLeave({ go });
    history?.addEventListener("navigate", onNavigate);
    window.addEventListener("beforeunload", onBeforeUnload);
    // Captured on the window, so it runs before the link's own handler.
    window.addEventListener("click", onClick, true);
    return () => {
      if (guardRef) guardRef.current = null;
      history?.removeEventListener("navigate", onNavigate);
      window.removeEventListener("beforeunload", onBeforeUnload);
      window.removeEventListener("click", onClick, true);
    };
  }, [active, guardRef, router]);

  return (
    <AlertDialog open={leave !== null} onOpenChange={(open) => !open && setLeave(null)}>
      <AlertDialogContent {...returnFocus}>
        <AlertDialogHeader>
          <AlertDialogTitle>Leave without saving?</AlertDialogTitle>
          <AlertDialogDescription>What you typed will be lost.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep editing</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => {
              leaving.current = true;
              onDiscard();
              leave?.go();
            }}
          >
            Discard changes
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
