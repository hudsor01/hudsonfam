import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { DashboardBreadcrumbs } from "@/components/dashboard/breadcrumbs";
import { Button } from "@/components/ui/button";
import { SectionHeader } from "@/components/ui/section-header";
import { requireFamilyTreeEditor } from "@/lib/family-tree/access";
import { changesBetween, personToForm, treeProblem } from "@/lib/family-tree/edit";
import { buildFamilyLayout } from "@/lib/family-tree/family";
import { loadPeople } from "@/lib/family-tree/store";
import { lifespan, ROOT_ID } from "@/lib/family-tree/tree";
import { DeletePerson } from "../delete-person";
import { PersonForm } from "../person-form";
import { personOptions } from "../person-options";

export const metadata: Metadata = { title: "Edit Family Tree" };

export default async function EditPersonPage({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  await requireFamilyTreeEditor();
  const { id } = await params;
  const { people, versions } = await loadPeople();
  if (!Object.hasOwn(people, id)) notFound();
  const person = people[id];

  // The chart only draws parents above the line it starts from.
  const onSpine = buildFamilyLayout({ people, rootId: ROOT_ID }).byId.get(id)?.isAncestor;
  const canAddParent = onSpine && !(person.father && person.mother);

  const rest = { ...people };
  delete rest[id];

  return (
    <div className="max-w-4xl">
      <DashboardBreadcrumbs
        items={[{ label: "Edit Family Tree", href: "/dashboard/family-tree" }, { label: person.name }]}
      />
      <div className="flex flex-wrap items-start justify-between gap-4">
        <SectionHeader title={person.name} subtitle={lifespan(person) || undefined} />
        <div className="mt-1 flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href={`/family-tree?person=${id}`}>View in tree</Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href={`/dashboard/family-tree/new?childOf=${id}`}>Add child</Link>
          </Button>
          {canAddParent && (
            <Button asChild variant="outline" size="sm">
              <Link href={`/dashboard/family-tree/new?parentOf=${id}`}>Add parent</Link>
            </Button>
          )}
          {id !== ROOT_ID && (
            <DeletePerson
              id={id}
              name={person.name}
              problem={treeProblem(rest, changesBetween(people, rest))}
            />
          )}
        </div>
      </div>
      {/* Keyed by version, so an undo or a save elsewhere reloads the form. */}
      <PersonForm
        key={versions[id]}
        id={id}
        version={versions[id]}
        initial={personToForm(person)}
        options={personOptions(people, id)}
      />
    </div>
  );
}
