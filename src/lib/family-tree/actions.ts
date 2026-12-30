"use server";

import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import type { Prisma } from "../../../generated/prisma/client";
import { FAMILY_TREE_TAG, PUBLIC_PHOTOS_TAG } from "@/lib/cache-tags";
import prisma from "@/lib/prisma";
import { isTransactionConflict } from "@/lib/prisma-errors";
import { idSchema } from "@/lib/schemas";
import { pickSlug, slugify } from "@/lib/slug";
import { canEditFamilyTree } from "./access";
import {
  assignParents,
  changesBetween,
  newDoubts,
  personFromForm,
  treeProblem,
  undoableChanges,
  type People,
} from "./edit";
import { personFormSchema } from "./person-schema";
import { loadChanges, loadPeople, toRow } from "./store";

// These return a sentence rather than a code: most of them have to name people.
/**
 * `changed` is false when what was saved is what was already there. `unlikely`
 * means it can still be saved, by sending it again as confirmed. `stale` means
 * the form was opened with an older copy of them, or that they have since been
 * deleted. `signedOut` means whoever sent it can't edit the tree.
 */
export type FamilyEditResult = { ok: true; changed: boolean } | Refusal;
interface Refusal {
  ok: false;
  message: string;
  unlikely?: boolean;
  stale?: boolean;
  signedOut?: boolean;
}

const fail = (message: string): Refusal => ({ ok: false, message });
const INVALID = "That didn't look right. Check the form and try again.";
const GONE = "That person is no longer in the tree. Refresh the page.";
const GONE_WHILE_OPEN =
  "This person was deleted somewhere else after you opened this form. What you typed is still here: copy anything you want to keep, then load the latest.";
const STALE =
  "This person was changed somewhere else after you opened this form. What you typed is still here: copy anything you want to keep, then load the latest.";
const UNDO_STALE = "This changed since you opened the page. Refresh it and try again.";
const SIGNED_OUT: Refusal = {
  ok: false,
  message: "You're no longer signed in as the owner. Sign in again in another tab, then come back and try again.",
  signedOut: true,
};
const BUSY = "Something else was being saved at the same moment. Try again.";

interface Edit {
  people: People;
  summary: string;
}

/**
 * Every edit goes through here: read the whole tree, change it, refuse it if
 * the result can't be drawn, then write the people who differ and a record of
 * how they were. Serializable, so the tree that was checked is the one saved.
 */
async function commit(
  edit: (
    people: People,
    versions: Record<string, string>,
    tx: Prisma.TransactionClient,
  ) => Edit | string | Promise<Edit | string>,
  confirmed = true,
): Promise<FamilyEditResult> {
  let changed = true;
  let unlikely = false;
  try {
    const problem = await prisma.$transaction(
      async (tx) => {
        unlikely = false;
        const { people, versions } = await loadPeople(tx);
        const next = await edit(people, versions, tx);
        if (typeof next === "string") return next;

        const changes = changesBetween(people, next.people);
        // Set either way: a transaction can run more than once.
        changed = changes.length > 0;
        if (!changed) return null;
        const refused = treeProblem(next.people, changes);
        if (refused) return refused;
        const unsure = confirmed ? [] : newDoubts(people, next.people);
        if (unsure.length) {
          unlikely = true;
          return unsure.join(" ");
        }

        // New people go in without parents first, and deletions go last, so no
        // row ever points at one that isn't there.
        for (const { id, before, after } of changes) {
          if (!before && after) {
            await tx.familyPerson.create({
              data: { ...toRow(after), id, fatherId: null, motherId: null },
            });
          }
        }
        for (const { id, after } of changes) {
          if (after) await tx.familyPerson.update({ where: { id }, data: toRow(after) });
        }
        for (const { id, after } of changes) {
          if (!after) await tx.familyPerson.delete({ where: { id } });
        }
        // Photos keep a copy of the name, so it is still there if the person is deleted.
        for (const { id, before, after } of changes) {
          if (after && after.name !== before?.name) {
            await tx.photoPerson.updateMany({ where: { personId: id }, data: { name: after.name } });
          }
        }
        await tx.familyChange.create({
          data: { summary: next.summary, people: changes as unknown as Prisma.InputJsonValue },
        });
        return null;
      },
      { isolationLevel: "Serializable" },
    );
    if (problem) return { ok: false, message: problem, unlikely, stale: problem === STALE || problem === GONE_WHILE_OPEN };
  } catch (err) {
    if (isTransactionConflict(err)) return fail(BUSY);
    throw err;
  }

  if (!changed) return { ok: true, changed };

  updateTag(FAMILY_TREE_TAG);
  // Photos name people and link to them.
  updateTag(PUBLIC_PHOTOS_TAG);
  revalidatePath("/family-tree");
  return { ok: true, changed };
}

const saveSchema = z.object({
  /** null adds someone new. */
  id: idSchema.nullable(),
  /** The copy the form was opened with. */
  version: z.string().max(40).nullable(),
  /** Adding someone as this person's parent. */
  parentOf: idSchema.nullable(),
  values: personFormSchema,
  /** Saves it even if something looks unlikely. */
  confirmed: z.boolean(),
});

/** Says who was saved, so the page can open someone it has only just added. */
export async function savePerson(
  input: z.input<typeof saveSchema>,
): Promise<{ ok: true; changed: boolean; id: string } | Refusal> {
  if (!(await canEditFamilyTree())) return SIGNED_OUT;
  const parsed = saveSchema.safeParse(input);
  if (!parsed.success) return fail(INVALID);
  const { version, parentOf, values, confirmed } = parsed.data;
  let saved = "";

  const result = await commit(async (people, versions, tx) => {
    if (parsed.data.id) {
      const { id } = parsed.data;
      saved = id;
      if (!people[id]) return GONE_WHILE_OPEN;
      if (versions[id] !== version) return STALE;
      const person = personFromForm(id, values, people);
      return { people: { ...people, [id]: person }, summary: `Edited ${person.name}` };
    }

    // Never the id of someone deleted who is still in a photo: it would link to the wrong person.
    const base = slugify(values.name);
    const inPhotos = await tx.photoPerson.findMany({
      where: { personId: { startsWith: base } },
      select: { personId: true },
    });
    const id = pickSlug(base, new Set([...Object.keys(people), ...inPhotos.map((p) => p.personId!)]));
    saved = id;
    const next = { ...people, [id]: personFromForm(id, values, people) };
    if (parentOf) {
      const child = people[parentOf];
      if (!child) return GONE_WHILE_OPEN;
      if (child.father && child.mother) return `${child.name} already has two parents.`;
      const parents = assignParents(next, [child.father ?? child.mother ?? "", id]);
      next[parentOf] = { ...child, father: undefined, mother: undefined, ...parents };
    }
    return { people: next, summary: `Added ${values.name}` };
  }, confirmed);
  return result.ok ? { ...result, id: saved } : result;
}

export async function deletePerson(id: string): Promise<FamilyEditResult> {
  if (!(await canEditFamilyTree())) return SIGNED_OUT;
  if (!idSchema.safeParse(id).success) return fail(INVALID);

  return commit((people) => {
    if (!people[id]) return GONE;
    const { [id]: gone, ...rest } = people;
    return { people: rest, summary: `Deleted ${gone.name}` };
  });
}

/** Puts everyone in one edit back as they were. The undo is itself an edit, so it can be undone. */
export async function undoChange(id: string): Promise<FamilyEditResult> {
  if (!(await canEditFamilyTree())) return SIGNED_OUT;
  if (!idSchema.safeParse(id).success) return fail(INVALID);

  return commit(async (people, _versions, tx) => {
    const changes = await loadChanges(tx);
    const change = changes.find((c) => c.id === id);
    if (!change || !undoableChanges(changes, people).has(id)) return UNDO_STALE;
    const next = { ...people };
    for (const c of change.people) {
      if (c.before) next[c.id] = c.before;
      else delete next[c.id];
    }
    return { people: next, summary: `Undid: ${change.summary}`.slice(0, 300) };
  });
}
