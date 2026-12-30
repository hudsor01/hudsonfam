import prisma from "@/lib/prisma";
import { SectionHeader } from "@/components/ui/section-header";
import { connection } from "next/server";
import { DashboardBreadcrumbs } from "@/components/dashboard/breadcrumbs";
import { requireRole } from "@/lib/session";
import { actorFromSession, canPublish } from "@/lib/permissions";
import { UploadForm } from "./upload-form";

export default async function UploadPage() {
  await connection();
  const session = await requireRole(["owner", "admin", "member"]);
  const actor = actorFromSession(session);
  // A photo in a collection is public, so only the owner picks one here. The
  // upload route checks the same rule again.
  if (!canPublish(actor)) {
    return (
      <div>
        <SectionHeader
          title="Add photos"
          subtitle="Choose photos from your phone or computer. Richard looks at them before they appear on the site."
        />
        <div className="mt-6">
          <UploadForm waits />
        </div>
      </div>
    );
  }

  const collections = await prisma.collection.findMany({
    orderBy: { title: "asc" },
    select: { id: true, title: true },
  });

  return (
    <div>
      <DashboardBreadcrumbs items={[{ label: "Photos", href: "/dashboard/photos" }, { label: "Upload" }]} />
      <SectionHeader title="Upload Photos" subtitle="Add photos to your collection" />
      <div className="mt-6">
        <UploadForm collections={collections} />
      </div>
    </div>
  );
}
