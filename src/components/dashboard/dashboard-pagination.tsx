import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import { pageHref, pageItems } from "@/lib/pagination";

type DashboardPaginationProps = {
  basePath: string;
  page: number;
  totalPages: number;
};

/**
 * DATA-02: `?page=` pagination bar for the dashboard photo lists (Photos, Trash).
 * Numbers from `sm` up; below `sm`, icon-only Previous/Next around "Page p of N".
 * Boundary Previous/Next stay in place as disabled items so the bar never shifts.
 */
export function DashboardPagination({ basePath, page, totalPages }: DashboardPaginationProps) {
  if (totalPages <= 1) return null;

  const isFirst = page <= 1;
  const isLast = page >= totalPages;

  return (
    <Pagination className="mt-8" aria-label="Photo pages">
      <PaginationContent>
        <PaginationItem>
          <PaginationPrevious href={isFirst ? undefined : pageHref(basePath, page - 1)} />
        </PaginationItem>

        {pageItems(page, totalPages).map((item, i) =>
          item === "ellipsis" ? (
            <PaginationItem key={`ellipsis-${i}`} className="hidden sm:block">
              <PaginationEllipsis />
            </PaginationItem>
          ) : (
            <PaginationItem key={item} className="hidden sm:block">
              <PaginationLink href={pageHref(basePath, item)} isActive={item === page}>
                {item}
              </PaginationLink>
            </PaginationItem>
          ),
        )}

        <PaginationItem className="sm:hidden">
          <span className="px-2 text-sm text-muted-foreground">
            Page {page} of {totalPages}
          </span>
        </PaginationItem>

        <PaginationItem>
          <PaginationNext href={isLast ? undefined : pageHref(basePath, page + 1)} />
        </PaginationItem>
      </PaginationContent>
    </Pagination>
  );
}
