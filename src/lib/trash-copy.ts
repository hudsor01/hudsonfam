// DATA-06 / UI-SPEC Surface 1 Copywriting Contract: Trash copy as pure helpers.
// Client-safe (no server imports): the Trash page formats dates and the client
// grid builds badge, dialog and toast text from the same functions. Every count
// goes through `plural`, so a literal "s" suffix in parentheses never renders.
import { plural } from "@/lib/utils";

/** Days-left badge: `Deletes today`, `1 day left`, `{n} days left`. */
export function daysLeftLabel(n: number): string {
  return n <= 0 ? "Deletes today" : `${plural(n, "day")} left`;
}

/** Delete permanently dialog body for a photo with `n` days left. */
export function deletePermanentlyBody(n: number): string {
  return n <= 0
    ? "It will be deleted now. You won't be able to restore it."
    : `It will be deleted now instead of in ${plural(n, "day")}. You won't be able to restore it.`;
}

/** Empty Trash dialog body for `n` photos in Trash. */
export function emptyTrashBody(n: number): string {
  return n === 1
    ? "The photo in Trash will be deleted permanently. You won't be able to restore it."
    : `All ${n} photos in Trash will be deleted permanently. You won't be able to restore them.`;
}

/** Empty Trash ran one batch and photos are left over: ask the owner to run it again. */
export function emptyTrashPartialMessage(purged: number, remaining: number): string {
  const left =
    remaining === 1 ? "1 photo is still in Trash." : `${remaining} photos are still in Trash.`;
  return `Deleted ${plural(purged, "photo")}. ${left} Choose Empty Trash again to finish.`;
}

/** `Mon D, YYYY` in the family's time zone (same format as the members table). */
export function formatDeletedDate(d: Date): string {
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "America/Chicago",
  });
}
