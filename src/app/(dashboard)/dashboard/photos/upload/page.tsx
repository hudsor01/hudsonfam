import prisma from "@/lib/prisma";
import { SectionHeader } from "@/components/ui/section-header";
import { connection } from "next/server";
import { DashboardBreadcrumbs } from "@/components/dashboard/breadcrumbs";
import { requireRole } from "@/lib/session";
import { actorFromSession, canMutateCollection } from "@/lib/permissions";
import { UploadForm } from "./upload-form";

export default async function UploadPage() {
  await connection();
  const session = await requireRole(["owner", "admin", "member"]);
  const actor = actorFromSession(session);
  const collections = await prisma.collection.findMany({
    orderBy: { title: "asc" },
    select: { id: true, title: true, kind: true, createdById: true },
  });
  // Surfaces owner-only; albums: owner/admin all, members only their own (D-06/D-07).
  // The upload route re-checks the same rule server-side.
  const eligible = collections
    .filter((c) => canMutateCollection(actor, c))
    .map(({ id, title, kind }) => ({ id, title, kind }));

  return (
    <div>
      <DashboardBreadcrumbs items={[{ label: "Photos", href: "/dashboard/photos" }, { label: "Upload" }]} />
      <SectionHeader title="Upload Photos" subtitle="Add photos to your collection" />
      <div className="mt-6">
        <UploadForm collections={eligible} />
      </div>
    </div>
  );
}
