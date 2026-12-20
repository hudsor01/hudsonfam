// Shared menu bounds (44 WR-04, Phase 50 D-04/D-05). No directive and no
// imports: imported by the "use server" my-menu action and the client
// MenuProvider, so the browser and the server honor the same limits.

export const MENU_MAX_ITEMS = 200;
export const MENU_SLUG_MAX = 200;
// DoS guard: the only whole-list rejection; elements below it are filtered.
export const MENU_RAW_MAX = 5000;

export const MENU_FULL_MESSAGE = `Your menu holds up to ${MENU_MAX_ITEMS} recipes. Remove one to add another.`;

// 50 IN-07: shown once when a saved menu over the cap is trimmed on load.
export const MENU_TRIMMED_MESSAGE = `Your menu holds up to ${MENU_MAX_ITEMS} recipes, so only the first ${MENU_MAX_ITEMS} were kept.`;

export function isMenuSlug(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length >= 1 &&
    value.length <= MENU_SLUG_MAX
  );
}

/** Keep valid slugs, dedupe (first occurrence wins), cap at MENU_MAX_ITEMS. */
export function sanitizeMenuSlugs(values: readonly unknown[]): string[] {
  const seen = new Set<string>();
  for (const v of values) {
    if (isMenuSlug(v)) seen.add(v);
    if (seen.size >= MENU_MAX_ITEMS) break;
  }
  return Array.from(seen);
}
