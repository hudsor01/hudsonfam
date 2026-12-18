// DATA-02: offset pagination for dashboard photo lists (Photos, Trash).
// Pure and client-safe: no Prisma or server imports.
import { z } from "zod";

/** Photos per dashboard page. Fixed server-side; never read from the request. */
export const DASHBOARD_PAGE_SIZE = 48;

const pageSchema = z.coerce.number().int().min(1).catch(1);

/** `?page=` to a page number >= 1. Missing, junk, fractional or < 1 values give 1. */
export function parsePageParam(raw: string | string[] | undefined): number {
  const first = Array.isArray(raw) ? raw[0] : raw;
  return pageSchema.parse(first);
}

/** Number of pages for `total` items; at least 1 so an empty list still has page 1. */
export function totalPagesFor(total: number, size: number = DASHBOARD_PAGE_SIZE): number {
  return Math.max(1, Math.ceil(total / size));
}

export type PageItem = number | "ellipsis";

const MAX_UNCOLLAPSED = 7;

/**
 * Page numbers to show: every page up to 7 pages, otherwise
 * 1, …, p-1, p, p+1, …, N with an ellipsis only where it hides a page.
 */
export function pageItems(page: number, totalPages: number): PageItem[] {
  if (totalPages <= MAX_UNCOLLAPSED) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const shown = [...new Set([1, page - 1, page, page + 1, totalPages])]
    .filter((n) => n >= 1 && n <= totalPages)
    .sort((a, b) => a - b);

  const items: PageItem[] = [];
  shown.forEach((n, i) => {
    if (i > 0 && n - shown[i - 1] > 1) items.push("ellipsis");
    items.push(n);
  });
  return items;
}

/**
 * Link for a page: page 1 is the bare path, never `?page=1`. Filters ride in
 * the base path (`/dashboard/photos?alt=review`), so `page` joins with `&`.
 */
export function pageHref(basePath: string, page: number): string {
  if (page <= 1) return basePath;
  return `${basePath}${basePath.includes("?") ? "&" : "?"}page=${page}`;
}
