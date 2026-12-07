import { redirect } from "next/navigation";
import { SectionHeader } from "@/components/ui/section-header";
import { DashboardBreadcrumbs } from "@/components/dashboard/breadcrumbs";
import { CollectionForm } from "../collection-form";
import { createCollection } from "@/lib/collection-actions";
import type { ActionResult } from "@/lib/action-result";

export default function NewCollectionPage() {
  async function handleCreate(input: {
    title: string;
    description?: string;
  }): Promise<ActionResult> {
    "use server";
    const result = await createCollection(input);
    if (!result.ok) return result;
    redirect("/dashboard/photos/albums");
  }

  return (
    <div>
      <DashboardBreadcrumbs
        items={[
          { label: "Photos", href: "/dashboard/photos" },
          { label: "Collections", href: "/dashboard/photos/albums" },
          { label: "New Collection" },
        ]}
      />
      <SectionHeader title="New Collection" subtitle="Create a new photo collection" />
      <div className="mt-6">
        <CollectionForm action={handleCreate} />
      </div>
    </div>
  );
}
