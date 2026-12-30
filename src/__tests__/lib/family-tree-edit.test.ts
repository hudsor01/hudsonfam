// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const updateTag = vi.fn();
vi.mock("next/cache", () => ({
  updateTag: (tag: string) => updateTag(tag),
  revalidatePath: vi.fn(),
  cacheLife: vi.fn(),
  cacheTag: vi.fn(),
}));
const redirect = vi.fn((to: string) => {
  throw new Error(`redirect ${to}`);
});
vi.mock("next/navigation", () => ({ redirect: (to: string) => redirect(to) }));
const requireRole = vi.fn();
vi.mock("@/lib/session", () => ({ requireRole: (roles: string[]) => requireRole(roles) }));
vi.mock("@/lib/auth", () => ({ auth: {} }));

import "../mocks/prisma";
import { passthroughTransaction, prismaMock } from "../mocks/prisma";
import { matchNames } from "@/components/family-tree/editor/parent-picker";
import { deletePerson, savePerson, undoChange } from "@/lib/family-tree/actions";
import {
  assignParents,
  changesBetween,
  describeChange,
  newDoubts,
  personFromForm,
  personToForm,
  samePerson,
  treeProblem,
  undoableChanges,
  type People,
  type SavedChange,
} from "@/lib/family-tree/edit";
import { matchesNames } from "@/lib/family-tree/names";
import { PEOPLE } from "@/lib/family-tree/people";
import { EMPTY_PERSON, personFormSchema } from "@/lib/family-tree/person-schema";
import { fromRow, toRow } from "@/lib/family-tree/store";
import { ROOT_ID } from "@/lib/family-tree/tree";

const problem = (next: People) => treeProblem(next, changesBetween(PEOPLE, next));
const withPerson = (id: string, change: object): People => ({
  ...PEOPLE,
  [id]: { ...PEOPLE[id], ...change },
});
const issues = (values: object) =>
  (personFormSchema.safeParse({ ...EMPTY_PERSON, name: "A", ...values }).error?.issues ?? []).map((i) =>
    i.path.join("."),
  );

describe("family tree rules", () => {
  it("passes everyone already in the tree through the form and the database unchanged", () => {
    for (const p of Object.values(PEOPLE)) {
      const parsed = personFormSchema.safeParse(personToForm(p));
      expect(parsed.error?.issues ?? [], p.name).toEqual([]);
      const saved = personFromForm(p.id, parsed.data!, PEOPLE);
      const parents = (x: typeof p) => [x.father, x.mother].filter(Boolean).sort();
      expect(parents(saved)).toEqual(parents(p));
      expect(samePerson({ ...saved, father: p.father, mother: p.mother }, p), p.name).toBe(true);
      const row = { ...toRow(p), id: p.id, createdAt: new Date(), updatedAt: new Date() };
      expect(samePerson(fromRow(row as never), p), p.name).toBe(true);
    }
    expect(treeProblem(PEOPLE, changesBetween({}, PEOPLE))).toBeNull();
  });

  it("puts parents in the right place whatever order they were chosen in", () => {
    const pair = { father: "robert-winston", mother: "nora-odom" };
    expect(assignParents(PEOPLE, ["nora-odom", "robert-winston"])).toEqual(pair);
    expect(assignParents(PEOPLE, ["robert-winston", "nora-odom"])).toEqual(pair);
    expect(assignParents(PEOPLE, ["", "ashley-govea"])).toEqual(
      PEOPLE["ashley-govea"]?.sex === "F" ? { mother: "ashley-govea" } : expect.anything(),
    );
    expect(assignParents(PEOPLE, ["", ""])).toEqual({});
  });

  it("refuses a tree the chart can't draw", () => {
    expect(problem(withPerson("robert-winston", { father: ROOT_ID }))).toMatch(/own ancestor/);
    expect(problem(withPerson("evan-luther", { father: undefined }))).toMatch(/Evan Luther would not appear/);
    expect(problem(withPerson("evan-luther", { father: "nobody" }))).toMatch(/isn't in the tree/);
    const without = (id: string) => Object.fromEntries(Object.entries(PEOPLE).filter(([key]) => key !== id));
    expect(problem(without(ROOT_ID))).toMatch(/can't be deleted/);
    expect(problem(without("chris-luther"))).toMatch(/Evan Luther would be left/);
    expect(problem(withPerson("evan-luther", { birth: "1900" }))).toBeNull();
    expect(problem(withPerson("richard-sr", { birth: "1920" }))).toMatch(/can't be a child of/);
    expect(problem(withPerson("richard-sr", { death: "1950" }))).toMatch(/before being born/);
  });

  it("keeps contact details, people-search sites and unsafe links out", () => {
    expect(issues({})).toEqual([]);
    expect(issues({ name: " " })).toEqual(["name"]);
    expect(issues({ evidence: "Call 214-555-0100" })).toEqual(["evidence"]);
    expect(issues({ notes: ["", "a@example.com"] })).toEqual(["notes.1"]);
    const url = (u: string) => issues({ sources: [{ label: "S", url: u, detail: "" }] });
    expect(url("https://example.com/a")).toEqual([]);
    expect(url("javascript:alert(1)")).toEqual(["sources.0.url"]);
    expect(url("https://www.spokeo.com/x")).toEqual(["sources.0.url"]);
    expect(issues({ sources: [{ label: "", url: "https://example.com", detail: "" }] })).toEqual(["sources.0.label"]);
    expect(issues({ birth: "a while ago" })).toEqual(["birth"]);
    expect(issues({ living: true, death: "2001" })).toEqual(["death"]);
  });
});

describe("family tree history", () => {
  const evan = PEOPLE["evan-luther"];
  const named = { ...evan, nickname: "Ev" };
  const change = (id: string, summary: string, before: object | null, after: object | null) =>
    ({ id, summary, people: [{ id: evan.id, before, after }] }) as SavedChange;
  const add = change("add", "Added Evan", null, evan);
  const edit = change("edit", "Edited Evan", evan, named);
  const remove = change("delete", "Deleted Evan", named, null);
  const restore = change("restore", "Undid: Deleted Evan", null, named);
  const again = change("again", "Deleted Evan", named, null);
  /** Oldest first, for reading; the function takes them newest first. */
  const undoable = (now: object | null, ...changes: SavedChange[]) => [
    ...undoableChanges(changes.reverse(), (now ? { [evan.id]: now } : {}) as People),
  ];

  it("offers Undo on the last edit only, not on an older one that matches again", () => {
    expect(undoable(null, add, edit, remove)).toEqual(["delete"]);
    expect(undoable(null, add, edit, remove, restore, again)).toEqual(["again"]);
  });

  it("steps back through earlier edits as later ones are undone", () => {
    expect(undoable(named, add, edit, remove, restore)).toEqual(["restore", "edit"]);
    const unedit = change("unedit", "Undid: Edited Evan", named, evan);
    expect(undoable(evan, add, edit, remove, restore, unedit)).toEqual(["unedit", "add"]);
  });

  it("says what was done and which details changed", () => {
    const words = (c: SavedChange) => {
      const { action, name, details } = describeChange(c);
      return [action, name, details].filter(Boolean).join(" / ");
    };
    expect(words(add)).toBe("Added / Evan Luther");
    expect(words(edit)).toBe("Edited / Evan Luther / nickname");
    expect(words(restore)).toBe("Restored / Evan Luther");
    expect(words(change("x", "Undid: Added Evan", evan, null))).toBe("Undid adding / Evan Luther");
    const moved = { ...evan, father: undefined, mother: "angela-luther", notes: ["A"] };
    expect(words(change("x", "Undid: Edited Evan", evan, moved))).toBe(
      "Undid an edit to / Evan Luther / parents and notes",
    );
  });

  it("finds parents by every word typed, in any of their names", () => {
    expect(matchNames("", "angela", ["Elizabeth Garlington"])).toBe(0);
    expect(matchNames("", "richard sr", ["Richard Wayne Hudson Sr."])).toBe(1);
  });
});

describe("family tree search", () => {
  it("finds a name by any of its words, in any order", () => {
    const names = ["Robert Winston Hudson Sr.", undefined, "Bob O\u2019Neil"];
    for (const typed of ["", "robert hudson", "hudson rob", "Hudson,  Robert", "bob", "o'neil"]) {
      expect(matchesNames(typed, names), typed).toBe(true);
    }
    expect(matchesNames("robert moak", names)).toBe(false);
    expect(matchesNames("jose", ["Jos\u00e9 Garc\u00eda"])).toBe(true);
  });
});

describe("family tree doubts", () => {
  const alice = PEOPLE["alice-moak"]; // born 1875
  const withChild = (child: object) => ({
    ...PEOPLE,
    kid: { id: "kid", name: "Kid", sex: "?", mother: alice.id, ...child } as const,
  });

  it("questions a parent's age, a birth after a parent's death, and a name used twice", () => {
    expect(newDoubts(PEOPLE, withChild({ birth: "1900" }))).toEqual([]);
    expect(newDoubts(PEOPLE, withChild({ birth: "1876" }))).toEqual([
      "Alice Moak would have been 1 when Kid was born.",
    ]);
    expect(newDoubts(PEOPLE, withChild({ birth: "1990" }))).toHaveLength(1);
    const twice = { ...PEOPLE, twin: { ...PEOPLE["evan-luther"], id: "twin" } };
    expect(newDoubts(PEOPLE, twice).join()).toMatch(/two children called Evan Luther/);
    const orphan = { ...withChild({ birth: "1900" }), [alice.id]: { ...alice, death: "1890" } };
    expect(newDoubts(PEOPLE, orphan).join()).toMatch(/after Alice Moak died \(1890\)/);
  });

  it("does not repeat a doubt the tree already had", () => {
    const before = withChild({ birth: "1876" });
    expect(newDoubts(before, { ...before, kid: { ...before.kid, notes: ["A"] } })).toEqual([]);
  });
});

describe("family tree actions", () => {
  const owner = { user: { role: "owner", email: "Owner@Test.com", emailVerified: true } };
  const version = new Date("2026-01-01");
  const child = { ...EMPTY_PERSON, name: "New Child", parentA: "evan-luther" };
  const add = () => savePerson({ id: null, version: null, parentOf: null, values: child, confirmed: false });

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("OWNER_EMAIL", "owner@test.com");
    requireRole.mockResolvedValue(owner);
    passthroughTransaction();
    prismaMock.familyPerson.findMany.mockResolvedValue(
      Object.values(PEOPLE).map((p) => ({ ...toRow(p), id: p.id, createdAt: version, updatedAt: version })),
    );
  });

  it.each([
    ["another owner", { ...owner.user, email: "someone@test.com" }, "owner@test.com"],
    ["an unverified address", { ...owner.user, emailVerified: false }, "owner@test.com"],
    ["an admin with the address", { ...owner.user, role: "admin" }, "owner@test.com"],
    ["everyone when OWNER_EMAIL is unset", owner.user, ""],
  ])("turns away %s before touching the database", async (_who, user, setting) => {
    vi.stubEnv("OWNER_EMAIL", setting);
    requireRole.mockResolvedValue({ user });
    for (const call of [add, () => deletePerson("evan-luther"), () => undoChange("c1")]) {
      await expect(call()).rejects.toThrow("redirect /");
    }
    expect(requireRole).toHaveBeenCalledWith(["owner"]);
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it("adds a person, records it and refreshes the public page", async () => {
    expect(await add()).toEqual({ ok: true, changed: true, id: "new-child" });
    expect(prismaMock.familyPerson.create.mock.calls[0][0].data).toMatchObject({ id: "new-child", fatherId: null });
    expect(prismaMock.familyPerson.update.mock.calls[0][0].data).toMatchObject({ fatherId: "evan-luther" });
    expect(prismaMock.familyChange.create.mock.calls[0][0].data.summary).toBe("Added New Child");
    expect(updateTag).toHaveBeenCalledWith("family-tree");
  });

  it("asks about something unlikely, and saves it once confirmed", async () => {
    const values = { ...child, name: "Evan Luther", parentA: "chris-luther" };
    const save = (confirmed: boolean) =>
      savePerson({ id: null, version: null, parentOf: null, values, confirmed });
    expect(await save(false)).toMatchObject({ ok: false, unlikely: true });
    expect(prismaMock.familyPerson.create).not.toHaveBeenCalled();
    expect(await save(true)).toMatchObject({ ok: true, changed: true });
  });

  it("writes nothing when a save is refused or out of date", async () => {
    const evan = PEOPLE["evan-luther"];
    const save = (v: string, values: object) =>
      savePerson({ id: evan.id, version: v, parentOf: null, values: { ...personToForm(evan), ...values }, confirmed: false });
    expect(await save("old", {})).toMatchObject({ ok: false, message: expect.stringMatching(/changed since/) });
    expect(await save(version.toISOString(), { parentA: "" })).toMatchObject({ ok: false });
    expect(await deletePerson("chris-luther")).toMatchObject({ ok: false });
    expect(await deletePerson(ROOT_ID)).toMatchObject({ ok: false });
    for (const write of ["create", "update", "delete"] as const) {
      expect(prismaMock.familyPerson[write]).not.toHaveBeenCalled();
    }
    expect(prismaMock.familyChange.create).not.toHaveBeenCalled();
    expect(updateTag).not.toHaveBeenCalled();
  });

  it("says so, and writes nothing, when a save changes nothing", async () => {
    const evan = PEOPLE["evan-luther"];
    const same = { id: evan.id, version: version.toISOString(), parentOf: null, values: personToForm(evan), confirmed: false };
    expect(await savePerson(same)).toEqual({ ok: true, changed: false, id: evan.id });
    expect(prismaMock.familyChange.create).not.toHaveBeenCalled();
    expect(updateTag).not.toHaveBeenCalled();
  });

  it("undoes a change only while nobody in it has changed since", async () => {
    const evan = PEOPLE["evan-luther"];
    const change = (after: object) =>
      prismaMock.familyChange.findMany.mockResolvedValue([
        {
          id: "c1",
          summary: "Edited Evan",
          createdAt: version,
          people: [{ id: evan.id, before: { ...evan, nickname: "Ev" }, after }],
        },
      ]);
    change({ ...evan, nickname: "Someone else" });
    expect(await undoChange("c1")).toMatchObject({ ok: false });
    expect(prismaMock.familyPerson.update).not.toHaveBeenCalled();
    change(evan);
    expect(await undoChange("c1")).toEqual({ ok: true, changed: true });
    expect(prismaMock.familyPerson.update.mock.calls[0][0].data.nickname).toBe("Ev");
  });
});
