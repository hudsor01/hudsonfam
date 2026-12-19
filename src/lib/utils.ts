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

const PHOTO_LABEL_MAX = 40;

/**
 * A short accessible name for a per-photo control (IN-B05): the first
 * non-blank candidate (title, alt text, caption), cut at a word boundary to
 * about 40 characters, else the photo's position ("photo 4"), so untitled
 * photos never all share one name.
 */
export function photoLabel(candidates: Array<string | null | undefined>, position: number): string {
  const text = candidates.map((c) => c?.trim()).find(Boolean);
  if (!text) return `photo ${position}`;
  if (text.length <= PHOTO_LABEL_MAX) return text;
  const cut = text.slice(0, PHOTO_LABEL_MAX);
  // Keep the last word when the cut lands right before a space.
  const space = text[PHOTO_LABEL_MAX] === " " ? PHOTO_LABEL_MAX : cut.lastIndexOf(" ");
  return `${(space > PHOTO_LABEL_MAX / 2 ? cut.slice(0, space) : cut).trimEnd()}…`;
}
