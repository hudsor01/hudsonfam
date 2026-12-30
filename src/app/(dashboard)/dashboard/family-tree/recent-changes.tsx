"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SectionHeader } from "@/components/ui/section-header";
import { ACTION_FALLBACK_MESSAGE } from "@/lib/action-result";
import { undoChange } from "@/lib/family-tree/actions";
import type { RecentChange } from "@/lib/family-tree/store";

export function RecentChanges({ changes }: { changes: RecentChange[] }) {
  const [pending, startTransition] = useTransition();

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
    <section className="mt-10">
      <SectionHeader label="Recent changes" />
      {changes.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Nothing changed yet. Each edit is listed here and can be undone.
        </p>
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border bg-card">
          {changes.map((c) => (
            <li key={c.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
              <div className="min-w-0 flex-1">
                <p className="break-words text-foreground">{c.summary}</p>
                <p className="text-xs text-muted-foreground">{c.when}</p>
              </div>
              {c.canUndo && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={pending}
                  onClick={() => undo(c.id)}
                  aria-label={`Undo: ${c.summary}`}
                >
                  Undo
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
