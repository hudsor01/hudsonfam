import { type ClassValue, clsx } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// tailwind-merge only knows Tailwind's default shadow scale. Register the
// theme shadows from globals.css (shadow-card / shadow-elevated / shadow-subtle /
// shadow-portrait / shadow-panel)
// so a theme shadow passed via className replaces a component's default shadow
// (e.g. shadcn's shadow-xs) instead of both classes surviving.
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      shadow: ["card", "elevated", "subtle", "portrait", "panel"],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** `1 photo`, `0 photos`, `3 people`: a count with the matching noun form. */
export function plural(n: number, noun: string, pluralNoun = `${noun}s`): string {
  return `${n} ${n === 1 ? noun : pluralNoun}`;
}
