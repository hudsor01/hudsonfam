import prisma from "@/lib/prisma";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/session";
import { TRASHED, TRASH_RETENTION_DAYS, daysLeft } from "@/lib/soft-delete";
import {
  DASHBOARD_PAGE_SIZE,
  pageHref,
  parsePageParam,
  totalPagesFor,
} from "@/lib/pagination";
import { formatDeletedDate } from "@/lib/trash-copy";
import { plural } from "@/lib/utils";
import { SectionHeader } from "@/components/ui/section-header";
import { DashboardBreadcrumbs } from "@/components/dashboard/breadcrumbs";
import { DashboardPagination } from "@/components/dashboard/dashboard-pagination";
import { TrashGrid, type TrashItem } from "./trash-grid";

const BASE_PATH = "/dashboard/photos/trash";
const RETENTION_NOTE = `Photos here are deleted for good after ${TRASH_RETENTION_DAYS} days.`;

// DATA-06 / D-08 (UI-SPEC Surface 1): the owner-only Trash. The page runs the
// owner gate itself (not only the dashboard layout), and there is no sidebar
// entry: the Photos page links here for the owner.
export default async function TrashPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  await connection();
  await requireRole(["owner"]);
  const page = parsePageParam((await searchParams).page);

  const total = await prisma.photo.count({ where: TRASHED });

  // A page past the end goes to the last page, so the list query never runs
  // with an out-of-range offset (same contract as the Photos page).
  const totalPages = totalPagesFor(total);
  if (total > 0 && page > totalPages) {
    redirect(pageHref(BASE_PATH, totalPages));
  }

  const photos = await prisma.photo.findMany({
    where: TRASHED,
    orderBy: [{ deletedAt: "desc" }, { id: "desc" }],
    skip: (page - 1) * DASHBOARD_PAGE_SIZE,
    take: DASHBOARD_PAGE_SIZE,
    select: { id: true, title: true, caption: true, deletedAt: true },
  });

  // One `now` for the whole page, so every card's days-left agrees.
  const now = new Date();
  const items: TrashItem[] = photos.map((photo) => {
    // The TRASHED filter guarantees deletedAt; `now` only satisfies the type.
    const deletedAt = photo.deletedAt ?? now;
    return {
      id: photo.id,
      name: photo.caption || photo.title || "photo",
      alt: photo.caption || photo.title || "Deleted photo",
      deletedAtIso: deletedAt.toISOString(),
      deletedLabel: `Deleted ${formatDeletedDate(deletedAt)}`,
      daysLeft: daysLeft(deletedAt, now),
    };
  });

  const subtitle = total > 0 ? `${plural(total, "photo")} · ${RETENTION_NOTE}` : RETENTION_NOTE;

  return (
    <div>
      <DashboardBreadcrumbs
        items={[{ label: "Photos", href: "/dashboard/photos" }, { label: "Trash" }]}
      />
      <SectionHeader title="Trash" subtitle={subtitle} />

      <TrashGrid items={items} total={total} />

      <DashboardPagination basePath={BASE_PATH} page={page} totalPages={totalPages} />
    </div>
  );
}
