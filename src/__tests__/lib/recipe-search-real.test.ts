import { beforeAll, describe, expect, it } from "vitest";
import { createRecipeSearch } from "@/lib/recipe-search";
import { getPublishedRecipes, getRecipeIndex, getRecipeSearchText } from "@/lib/recipes";

// Runs against the real recipe files and compares with a plain pattern match,
// so a spelling the book does not use (it says "corn meal", "cocoanut" and
// "catsup") cannot quietly stop working.
describe("recipe search on the real recipes", () => {
  let search: ReturnType<typeof createRecipeSearch>;
  let lines: { slug: string; text: string }[];
  beforeAll(async () => {
    search = createRecipeSearch(await getRecipeIndex(), await getRecipeSearchText());
    lines = (await getPublishedRecipes()).flatMap(({ slug, frontmatter: f }) =>
      [f.title, ...f.ingredients].map((text) => ({ slug, text })),
    );
  });

  it.each([
    ["buttermilk", /\bbuttermilk\b/i],
    ["cornmeal", /\bcorn[ -]?meal\b/i],
    ["corn meal", /\bcorn[ -]?meal\b/i],
    ["coconut", /\bcocoanuts?\b/i],
    ["ketchup", /\bcatsup\b/i],
    ["gelatin", /\bgelatine?\b/i],
    ["pimento", /\bpimientos?\b/i],
    ["molasses", /\bmolasses\b/i],
    ["eggplant", /\begg[ -]?plants?\b/i],
  ])("%s finds every recipe that uses it", (query, pattern) => {
    const expected = new Set(lines.filter((l) => pattern.test(l.text)).map((l) => l.slug));
    expect(expected.size).toBeGreaterThan(0);

    const { names, ingredients } = search(query);
    const found = new Set([...names, ...ingredients].map((h) => h.slug));
    expect([...expected].filter((slug) => !found.has(slug))).toEqual([]);
  });

  it("does not list unrelated recipes for a short word", () => {
    for (const { reason } of search("ham").ingredients) expect(reason).toMatch(/\bhams?\b/i);
    for (const { reason } of search("pea").ingredients) expect(reason).toMatch(/\bpeas?\b/i);
  });
});
