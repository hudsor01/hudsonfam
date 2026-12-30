import Link from "next/link";
import type { PublicMemory } from "@/lib/shared-item";
import { cn } from "@/lib/utils";

interface MemoriesProps {
  memories: PublicMemory[];
  /** Only the start of each, with a link to the page that has them all. */
  preview?: boolean;
}

const MORE = {
  memorial: { href: "/richard-hudson-sr#memorial-memories", text: "All memories of Richard Hudson Sr." },
  family: { href: "/photos#memories", text: "All family memories" },
} as const;

/** Memories people sent in, each with the name of the person who shared it. */
export function Memories({ memories, preview = false }: MemoriesProps) {
  return (
    <ul className={cn("mt-5 grid gap-5", preview && memories.length > 1 && "sm:grid-cols-2")}>
      {memories.map(({ about, name, memory, date, place }) => (
        <li key={`${name} ${memory}`}>
          <figure className="flex h-full flex-col rounded-xl border border-border bg-card p-6">
            <blockquote
              className={cn(
                "max-w-prose whitespace-pre-line break-words leading-relaxed text-foreground text-pretty",
                preview && "line-clamp-5",
              )}
            >
              {memory}
            </blockquote>
            <figcaption className="mt-4 text-sm text-muted-foreground">
              Shared by <span className="font-medium text-foreground">{name}</span>
              {[date, place].filter(Boolean).map((part) => ` · ${part}`)}
            </figcaption>
            {preview && (
              <Link
                href={MORE[about].href}
                className="mt-auto inline-flex min-h-11 items-end self-start pt-3 text-sm text-primary hover:text-primary/80 transition-colors"
              >
                {MORE[about].text} &rarr;
              </Link>
            )}
          </figure>
        </li>
      ))}
    </ul>
  );
}
