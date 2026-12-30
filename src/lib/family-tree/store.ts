import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import type { FamilyPerson, Prisma } from "../../../generated/prisma/client";
import { FAMILY_TREE_TAG } from "@/lib/cache-tags";
import prisma from "@/lib/prisma";
import {
  canonical,
  describeChange,
  undoableChanges,
  type People,
  type PersonChange,
  type SavedChange,
} from "./edit";
import type { Person, SourceRef } from "./people";
import { ROOT_ID, type FamilyData } from "./tree";

const RECENT_CHANGES = 20;
/** Formatted here, not in the browser: the two space the time differently, which breaks hydration. */
const WHEN = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "America/Chicago",
});

export function fromRow(row: FamilyPerson): Person {
  const { fatherId, motherId, sources, sex, ...rest } = row;
  const text = Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== null));
  return canonical({
    ...(text as unknown as Person),
    sex: sex as Person["sex"],
    father: fatherId ?? undefined,
    mother: motherId ?? undefined,
    sources: sources as unknown as SourceRef[],
  });
}

/** Every column, so a field that was cleared is cleared in the database too. */
export function toRow(p: Person) {
  return {
    name: p.name,
    birthName: p.birthName ?? null,
    nickname: p.nickname ?? null,
    sex: p.sex,
    birth: p.birth ?? null,
    birthPlace: p.birthPlace ?? null,
    death: p.death ?? null,
    deathPlace: p.deathPlace ?? null,
    burial: p.burial ?? null,
    fatherId: p.father ?? null,
    motherId: p.mother ?? null,
    evidence: p.evidence ?? null,
    marriage: p.marriage ?? null,
    occupation: p.occupation ?? null,
    notes: p.notes ?? [],
    sources: (p.sources ?? []) as unknown as Prisma.InputJsonValue,
    spouse: p.spouse ?? null,
    living: p.living ?? false,
  };
}

export async function loadPeople(db: Prisma.TransactionClient = prisma) {
  const rows = await db.familyPerson.findMany({ orderBy: { id: "asc" } });
  const people: People = {};
  const versions: Record<string, string> = {};
  for (const row of rows) {
    people[row.id] = fromRow(row);
    versions[row.id] = row.updatedAt.toISOString();
  }
  return { people, versions };
}

/** The public page's copy: cached until the owner saves a change. */
export async function getFamilyTree(): Promise<FamilyData> {
  "use cache: remote";
  cacheTag(FAMILY_TREE_TAG);
  cacheLife("hours");
  const { people } = await loadPeople();
  if (!people[ROOT_ID]) throw new Error("The family tree has no data: apply the database migrations.");
  // "Living" is a note for the owner, who is told it isn't public: leave it out.
  for (const person of Object.values(people)) delete person.living;
  return { people, rootId: ROOT_ID };
}

/** The latest edits, newest first. */
export async function loadChanges(db: Prisma.TransactionClient = prisma) {
  const rows = await db.familyChange.findMany({
    orderBy: { createdAt: "desc" },
    take: RECENT_CHANGES,
  });
  return rows.map(
    (row): SavedChange & { createdAt: Date } => ({
      id: row.id,
      summary: row.summary,
      people: row.people as unknown as PersonChange[],
      createdAt: row.createdAt,
    }),
  );
}

export async function recentChanges(people: People) {
  const changes = await loadChanges();
  const undoable = undoableChanges(changes, people);
  return changes.map((change) => {
    const described = describeChange(change);
    return {
      ...described,
      changeId: change.id,
      when: WHEN.format(change.createdAt),
      inTree: Object.hasOwn(people, described.id),
      canUndo: undoable.has(change.id),
    };
  });
}

export type RecentChange = Awaited<ReturnType<typeof recentChanges>>[number];
