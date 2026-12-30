// The rules for changing the tree. Pure, so the server action and the tests
// share them.
import { buildFamilyLayout } from "@/lib/family-tree/family";
import type { Person, SourceRef } from "./people";
import type { PersonFormValues } from "./person-schema";
import { ROOT_ID, yearOf } from "./tree";

export type People = Record<string, Person>;

export interface PersonChange {
  id: string;
  before: Person | null;
  after: Person | null;
}

/**
 * The same person with keys in a fixed order and nothing empty, so two copies
 * can be compared as text however the database returned them.
 */
export function canonical(p: Person): Person {
  const sources = (p.sources ?? []).map(
    (s): SourceRef => ({
      label: s.label,
      ...(s.url && { url: s.url }),
      ...(s.detail && { detail: s.detail }),
    }),
  );
  return {
    id: p.id,
    name: p.name,
    ...(p.birthName && { birthName: p.birthName }),
    ...(p.nickname && { nickname: p.nickname }),
    sex: p.sex,
    ...(p.birth && { birth: p.birth }),
    ...(p.birthPlace && { birthPlace: p.birthPlace }),
    ...(p.death && { death: p.death }),
    ...(p.deathPlace && { deathPlace: p.deathPlace }),
    ...(p.burial && { burial: p.burial }),
    ...(p.father && { father: p.father }),
    ...(p.mother && { mother: p.mother }),
    ...(p.evidence && { evidence: p.evidence }),
    ...(p.marriage && { marriage: p.marriage }),
    ...(p.occupation && { occupation: p.occupation }),
    ...(p.notes?.length && { notes: p.notes }),
    ...(sources.length && { sources }),
    ...(p.spouse && { spouse: p.spouse }),
    ...(p.living && { living: true }),
  };
}

export function samePerson(a: Person | null | undefined, b: Person | null | undefined): boolean {
  if (!a || !b) return !a && !b;
  return JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));
}

/** Everyone who differs between two versions of the tree. */
export function changesBetween(before: People, after: People): PersonChange[] {
  const ids = new Set([...Object.keys(before), ...Object.keys(after)]);
  return [...ids]
    .filter((id) => !samePerson(before[id], after[id]))
    .map((id) => ({
      id,
      before: before[id] ? canonical(before[id]) : null,
      after: after[id] ? canonical(after[id]) : null,
    }));
}

/**
 * The form asks for parents, not for a father and a mother. A man goes in the
 * father's place and a woman in the mother's; anyone else takes what is left.
 */
export function assignParents(people: People, ids: string[]): Pick<Person, "father" | "mother"> {
  const rank = (id: string) => ({ M: 0, "?": 1, F: 2 })[people[id]?.sex ?? "?"];
  const [first, second] = ids.filter(Boolean).sort((a, b) => rank(a) - rank(b));
  if (!first) return {};
  if (!second && rank(first) === 2) return { mother: first };
  return { father: first, mother: second };
}

export function personFromForm(id: string, v: PersonFormValues, people: People): Person {
  return canonical({
    ...v,
    id,
    ...assignParents(people, [v.parentA, v.parentB]),
    notes: v.notes.filter(Boolean),
    sources: v.sources.filter((s) => s.label),
  });
}

export function personToForm(p: Person): PersonFormValues {
  return {
    name: p.name,
    birthName: p.birthName ?? "",
    nickname: p.nickname ?? "",
    sex: p.sex,
    birth: p.birth ?? "",
    birthPlace: p.birthPlace ?? "",
    death: p.death ?? "",
    deathPlace: p.deathPlace ?? "",
    burial: p.burial ?? "",
    parentA: p.father ?? "",
    parentB: p.mother ?? "",
    evidence: p.evidence ?? "",
    spouse: p.spouse ?? "",
    marriage: p.marriage ?? "",
    occupation: p.occupation ?? "",
    living: p.living ?? false,
    notes: p.notes ?? [],
    sources: (p.sources ?? []).map((s) => ({
      label: s.label,
      url: s.url ?? "",
      detail: s.detail ?? "",
    })),
  };
}

const list = (names: string[]) =>
  names.length > 3
    ? `${names.slice(0, 3).join(", ")} and ${names.length - 3} more`
    : new Intl.ListFormat("en").format(names);

function ownAncestor(people: People): Person | undefined {
  const clear = new Set<string>();
  const open = new Set<string>();
  const visit = (id: string): boolean => {
    if (clear.has(id)) return false;
    if (open.has(id)) return true;
    open.add(id);
    const { father, mother } = people[id];
    const loops = [father, mother].some((p) => p && visit(p));
    open.delete(id);
    clear.add(id);
    return loops;
  };
  return Object.values(people).find((p) => visit(p.id));
}

/** Why this version of the tree can't be saved, in words for the editor; null when it can. */
export function treeProblem(people: People, changed: PersonChange[]): string | null {
  if (!people[ROOT_ID]) return "The chart is drawn from this entry, so it can't be deleted.";

  const everyone = Object.values(people);
  const orphans = everyone.filter((p) =>
    [p.father, p.mother].some((parent) => parent && !people[parent]),
  );
  if (orphans.length) {
    return `${list(orphans.map((p) => p.name))} would be left with a parent who isn't in the tree. Change or delete them first.`;
  }

  // Before the layout: it would never finish on a loop.
  const loop = ownAncestor(people);
  if (loop) return `That would make ${loop.name} their own ancestor.`;

  const year = (s?: string) => Number(yearOf(s) ?? Number.NaN);
  const touched = new Set(changed.map((c) => c.id));
  for (const p of everyone) {
    if (touched.has(p.id) && year(p.death) < year(p.birth)) {
      return `${p.name} can't have died before being born.`;
    }
    for (const id of [p.father, p.mother]) {
      if (!id || !(touched.has(p.id) || touched.has(id))) continue;
      if (year(people[id].birth) >= year(p.birth)) {
        return `${p.name} (born ${yearOf(p.birth)}) can't be a child of ${people[id].name} (born ${yearOf(people[id].birth)}).`;
      }
    }
  }

  const { byId } = buildFamilyLayout({ people, rootId: ROOT_ID });
  const missing = everyone.filter((p) => !byId.has(p.id));
  if (missing.length) {
    return `${list(missing.map((p) => p.name))} would not appear on the chart. Everyone needs a parent already in the tree, or must be an ancestor. Someone who married in goes in the Spouse field.`;
  }
  return null;
}
