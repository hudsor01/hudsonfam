import Link from "next/link";
import { ArrowRight } from "lucide-react";

const LINKS = [
  {
    href: "/family-tree",
    title: "Hudson Family Tree",
    text: "See who is who, and how everyone is related.",
  },
  {
    href: "/richard-hudson-sr",
    title: "In Memory",
    text: "Remembering Richard Hudson Sr., 1964\u20132025.",
  },
];

/** The two ways into the family's story, without opening the menu. */
export function FamilyLinks() {
  return (
    <nav aria-label="Our family" className="grid gap-5 sm:grid-cols-2">
      {LINKS.map(({ href, title, text }) => (
        <Link
          key={href}
          href={href}
          className="group flex items-center justify-between gap-4 rounded-xl border border-border bg-card p-6 hover:border-primary/40 transition-colors"
        >
          <span>
            <span className="block font-serif text-xl text-foreground group-hover:text-primary transition-colors">
              {title}
            </span>
            <span className="mt-1 block text-sm text-muted-foreground text-pretty">{text}</span>
          </span>
          <ArrowRight aria-hidden className="size-5 shrink-0 text-primary" />
        </Link>
      ))}
    </nav>
  );
}
