import type { Metadata } from "next";
import { connection } from "next/server";
import { DashboardBreadcrumbs } from "@/components/dashboard/breadcrumbs";
import { SectionHeader } from "@/components/ui/section-header";
import { requireFamilyTreeEditor } from "@/lib/family-tree/access";
import { EMPTY_PERSON } from "@/lib/family-tree/person-schema";
import { loadPeople } from "@/lib/family-tree/store";
import { PersonForm } from "../person-form";
import { personOptions } from "../person-options";

export const metadata: Metadata = { title: "Add to Family Tree" };

type Query = Record<"childOf" | "parentOf", string | string[] | undefined>;

export default async function NewPersonPage({ searchParams }: { searchParams: Promise<Query> }) {
  await connection();
  await requireFamilyTreeEditor();
  const { people } = await loadPeople();
  const query = await searchParams;
  const known = (id: Query["childOf"]) =>
    typeof id === "string" && Object.hasOwn(people, id) ? people[id] : undefined;
  const parent = known(query.childOf);
  const child = parent ? undefined : known(query.parentOf);

  const subtitle = parent
    ? `Child of ${parent.name}`
    : child
      ? `Parent of ${child.name}`
      : "Choose at least one parent, so they have a place on the chart.";

  return (
    <div className="max-w-4xl">
      <DashboardBreadcrumbs
        items={[{ label: "Edit Family Tree", href: "/dashboard/family-tree" }, { label: "Add person" }]}
      />
      <SectionHeader title="Add person" subtitle={subtitle} />
      <PersonForm
        id={null}
        version={null}
        parentOf={child?.id}
        initial={{ ...EMPTY_PERSON, parentA: parent?.id ?? "" }}
        options={personOptions(people)}
      />
    </div>
  );
}
