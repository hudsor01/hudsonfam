import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Plus } from "lucide-react";
import { DashboardBreadcrumbs } from "@/components/dashboard/breadcrumbs";
import { Button } from "@/components/ui/button";
import { SectionHeader } from "@/components/ui/section-header";
import { requireFamilyTreeEditor } from "@/lib/family-tree/access";
import { loadPeople, recentChanges } from "@/lib/family-tree/store";
import { lifespan } from "@/lib/family-tree/tree";
import { PeopleList } from "./people-list";
import { RecentChanges } from "./recent-changes";

export const metadata: Metadata = { title: "Edit Family Tree" };

export default async function EditFamilyTreePage() {
  await connection();
  await requireFamilyTreeEditor();
  const { people } = await loadPeople();
  const changes = await recentChanges(people);

  const rows = Object.values(people)
    .map((p) => ({
      id: p.id,
      name: p.name,
      birthName: p.birthName,
      nickname: p.nickname,
      dates: lifespan(p),
      parents: [p.father, p.mother].flatMap((id) => (id && people[id] ? [people[id].name] : [])),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className="max-w-4xl">
      <DashboardBreadcrumbs items={[{ label: "Edit Family Tree" }]} />
      <div className="flex flex-wrap items-start justify-between gap-4">
        <SectionHeader
          title="Edit Family Tree"
          subtitle="Changes appear on the public page as soon as you save."
        />
        <div className="mt-1 flex gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href="/family-tree">View tree</Link>
          </Button>
          <Button asChild size="sm">
            <Link href="/dashboard/family-tree/new">
              <Plus className="size-4" />
              Add person
            </Link>
          </Button>
        </div>
      </div>
      <PeopleList people={rows} />
      <RecentChanges changes={changes} />
    </div>
  );
}
