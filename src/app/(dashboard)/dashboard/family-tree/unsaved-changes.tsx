"use client";

import { useEffect, useState } from "react";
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

/**
 * While `active`, asks before a link, a reload or closing the tab throws away
 * what was typed. Links marked `data-discards-changes` go straight through.
 */
export function UnsavedChanges({ active, onDiscard }: { active: boolean; onDiscard: () => void }) {
  const router = useRouter();
  const [leavingFor, setLeavingFor] = useState<string | null>(null);

  useEffect(() => {
    if (!active) return;
    // The browser shows its own message for these.
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!link || link.target === "_blank" || link.origin !== window.location.origin) return;
      if ("discardsChanges" in link.dataset) return;
      e.preventDefault();
      e.stopPropagation();
      setLeavingFor(link.pathname + link.search + link.hash);
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    // Captured on the window, so it runs before the link's own handler.
    window.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      window.removeEventListener("click", onClick, true);
    };
  }, [active]);

  return (
    <AlertDialog open={leavingFor !== null} onOpenChange={(open) => !open && setLeavingFor(null)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Leave without saving?</AlertDialogTitle>
          <AlertDialogDescription>What you changed on this page will be lost.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep editing</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => {
              onDiscard();
              if (leavingFor) router.push(leavingFor);
            }}
          >
            Discard changes
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
