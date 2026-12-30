import Link from "next/link";
import { DashboardBreadcrumbs } from "@/components/dashboard/breadcrumbs";
import { Button } from "@/components/ui/button";
import { SectionHeader } from "@/components/ui/section-header";

export default function PersonNotFound() {
  return (
    <div className="max-w-4xl">
      <DashboardBreadcrumbs
        items={[{ label: "Edit Family Tree", href: "/dashboard/family-tree" }, { label: "Not found" }]}
      />
      <SectionHeader
        title="Not in the tree"
        subtitle="This person was deleted, or the link is wrong. Someone deleted can be brought back under Recent changes."
      />
      <Button asChild className="mt-6">
        <Link href="/dashboard/family-tree">Back to the editor</Link>
      </Button>
    </div>
  );
}
