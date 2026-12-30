"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

interface RecipeCategoryProps {
  id: string;
  title: string;
  count: number;
  children: ReactNode;
}

/**
 * One chapter of the recipe list. On a phone it opens and closes, so the page
 * starts as a short list of chapters; from `sm` up every chapter is open. The
 * recipes are always in the page, for search engines.
 */
export function RecipeCategory({ id, title, count, children }: RecipeCategoryProps) {
  const [open, setOpen] = useState(false);
  const listId = useId();

  // A link to a chapter (/recipes#pies) opens that chapter.
  useEffect(() => {
    const openIfLinked = () => {
      if (window.location.hash === `#${id}`) setOpen(true);
    };
    openIfLinked();
    window.addEventListener("hashchange", openIfLinked);
    return () => window.removeEventListener("hashchange", openIfLinked);
  }, [id]);

  return (
    <section id={id} className="scroll-mt-24">
      <h2 className="text-xl sm:text-2xl font-serif text-foreground font-normal border-b border-border sm:mb-4 sm:pb-2">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={listId}
          onClick={() => setOpen((o) => !o)}
          className="sm:hidden flex w-full min-h-12 items-center gap-2 py-2 text-left rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="min-w-0 flex-1">{title}</span>
          <span className="text-sm text-muted-foreground font-sans">{count}</span>
          <ChevronDown
            aria-hidden="true"
            className={cn(
              "size-5 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none",
              open && "rotate-180",
            )}
          />
        </button>
        <span className="max-sm:hidden">
          {title}
          <span className="ml-2 text-sm text-muted-foreground font-sans">{count}</span>
        </span>
      </h2>
      <div id={listId} className={cn("max-sm:py-3", !open && "max-sm:hidden")}>
        {children}
      </div>
    </section>
  );
}
