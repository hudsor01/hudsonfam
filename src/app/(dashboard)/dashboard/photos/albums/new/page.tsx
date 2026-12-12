import { connection } from "next/server";
import { requireRole } from "@/lib/session";
import { SectionHeader } from "@/components/ui/section-header";
import { DashboardBreadcrumbs } from "@/components/dashboard/breadcrumbs";
import { CollectionForm } from "../collection-form";
import { createCollection } from "@/lib/collection-actions";
import type { ActionResult } from "@/lib/action-result";

const COLLECTIONS_HREF = "/dashboard/photos/albums";

export default async function NewCollectionPage() {
  await connection();
  // AUTHZ-07: own check; the layout's check runs inside Suspense, concurrently with this page.
  await requireRole(["owner", "admin", "member"]);

  async function handleCreate(input: {
    title: string;
    description?: string;
  }): Promise<ActionResult> {
    "use server";
    // Return the result; CollectionForm navigates on success. Calling redirect()
    // here would reject the client's awaited action and surface a false error.
    return createCollection(input);
  }

  return (
    <div>
      <DashboardBreadcrumbs
        items={[
          { label: "Photos", href: "/dashboard/photos" },
          { label: "Collections", href: COLLECTIONS_HREF },
          { label: "New Collection" },
        ]}
      />
      <SectionHeader title="New Collection" subtitle="Create a new photo collection" />
      <div className="mt-6">
        <CollectionForm action={handleCreate} successHref={COLLECTIONS_HREF} />
      </div>
    </div>
  );
}
