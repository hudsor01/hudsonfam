import type { PublicMemory } from "@/lib/shared-item";

/** Memories people sent in, each with the name of the person who shared it. */
export function Memories({ memories }: { memories: PublicMemory[] }) {
  return (
    <ul className="mt-5 grid gap-5">
      {memories.map(({ name, memory, date, place }) => (
        <li key={`${name} ${memory}`}>
          <figure className="rounded-xl border border-border bg-card p-6">
            <blockquote className="max-w-prose whitespace-pre-line break-words leading-relaxed text-foreground text-pretty">
              {memory}
            </blockquote>
            <figcaption className="mt-4 text-sm text-muted-foreground">
              Shared by <span className="font-medium text-foreground">{name}</span>
              {[date, place].filter(Boolean).map((part) => ` · ${part}`)}
            </figcaption>
          </figure>
        </li>
      ))}
    </ul>
  );
}
