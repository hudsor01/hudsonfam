// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildFamilyLayout } from "@/lib/family-tree/family";
import { PEOPLE, ROOT_ID } from "@/lib/family-tree/people";
import { NODE_H, NODE_W } from "@/lib/family-tree/tree";

const people = Object.values(PEOPLE);
const tree = { people: PEOPLE, rootId: ROOT_ID };
const { byId, topGen } = buildFamilyLayout(tree);

describe("family tree data", () => {
  it("keys every person by their own id and names only parents that exist", () => {
    for (const [key, p] of Object.entries(PEOPLE)) {
      expect(p.id).toBe(key);
      for (const parent of [p.father, p.mother]) if (parent) expect(PEOPLE).toHaveProperty(parent);
    }
  });

  it("gives no exact birth date for anyone living", () => {
    const exact = people.filter(
      (p) => (p.living || p.id === ROOT_ID) && /\d{1,2} [A-Z][a-z]+ \d{4}/.test(p.birth ?? ""),
    );
    expect(exact.map((p) => p.id)).toEqual([]);
  });

  it("carries no phone numbers, email addresses or people-search sources", () => {
    const text = readFileSync("src/lib/family-tree/people.ts", "utf8");
    expect(text).not.toMatch(/\(?\b\d{3}\)?[-. ]\d{3}[-. ]\d{4}\b/);
    expect(text).not.toMatch(/[\w.]+@[\w-]+\.\w+/);
    const urls = people.flatMap((p) => p.sources ?? []).map((s) => s.url ?? "").join(" ");
    expect(urls).not.toMatch(/spokeo|instantcheckmate|fastpeoplesearch|beenverified|411\.com|veripages/i);
  });
});

describe("family tree layout", () => {
  it("draws everyone", () => {
    expect(people.filter((p) => !byId.has(p.id)).map((p) => p.id)).toEqual([]);
  });

  it.each(Array.from({ length: topGen }, (_, i) => i + 1))("overlaps no cards at depth %i", (depth) => {
    const { nodes } = buildFamilyLayout(tree, depth);
    const overlaps = nodes.flatMap((a, i) =>
      nodes
        .slice(i + 1)
        .filter((b) => Math.abs(a.x - b.x) < NODE_W && Math.abs(a.y - b.y) < NODE_H)
        .map((b) => `${a.person.id} / ${b.person.id}`),
    );
    expect(overlaps).toEqual([]);
  });
});

describe("family tree styles", () => {
  it("redefines none of the site's own color tokens", () => {
    const tokens = (file: string) =>
      [...readFileSync(`src/styles/${file}`, "utf8").matchAll(/^\s*(--[\w-]+):/gm)].map((m) => m[1]);
    const site = new Set(tokens("globals.css"));
    expect(tokens("family-tree.css").filter((t) => site.has(t))).toEqual([]);
  });
});
