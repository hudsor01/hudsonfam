import { describe, expect, it } from "vitest";
import { createRecipeSearch, type RecipeText } from "@/lib/recipe-search";
import type { RecipeIndexEntry } from "@/lib/recipes";

type Row = [title: string, category: string, ingredients: string[], instructions?: string[]];

const ROWS: Row[] = [
  ["Graham Bread", "Bread", ["2 cups graham flour", "1 cup sour milk"], ["Bake one hour."]],
  ["Pancakes", "Bread", ["1 cup buttermilk", "2 eggs"], ["Beat well."]],
  ["Apple Gems", "Bread", ["1 cup milk", "2 apples"], ["Bake in gem pans."]],
  ["Baked Apples", "Dessert", ["6 apples", "1/2 cup sugar"], ["Serve with whipped cream."]],
  ["Ham Loaf", "Meat", ["1 pound ham", "1 egg"], ["Bake one hour."]],
  ["Pea Soup", "Soup", ["1 can peas", "1 slice ham"], ["Simmer the peas. Strain and serve hot."]],
  ["Peach Pie", "Pie", ["6 peaches", "1 cup sugar"], ["Serve with buttermilk biscuits. Cool."]],
  ["Johnnycake", "Bread", ["2 cups corn meal", "1 cup sour cream", "1 cup milk"]],
  ["Indian Pudding", "Dessert", ["1/3 cup cornmeal", "1/2 cup molasses"]],
  ["Macaroons", "Cookies", ["2 cups cocoanut", "1 cookie, crushed"]],
  ["Meat Sauce", "Sauce", ["1/2 cup catsup", "1 hamburg steak"]],
  ["Soufflé", "Eggs", ["4 eggs"]],
];

const slugOf = (title: string) => title.toLowerCase().replace(/[^a-z]+/g, "-");
const INDEX: RecipeIndexEntry[] = ROWS.map(([title, category]) => ({
  slug: slugOf(title),
  title,
  category,
}));
const TEXTS: RecipeText[] = ROWS.map(([title, , ingredients, instructions = []]) => ({
  slug: slugOf(title),
  ingredients,
  instructions,
}));

const search = createRecipeSearch(INDEX, TEXTS);
const titles = (hits: { title: string }[]) => hits.map((h) => h.title);

describe("createRecipeSearch: names", () => {
  it("returns every recipe in book order for an empty search", () => {
    const r = search("  ");
    expect(titles(r.names)).toEqual(ROWS.map(([title]) => title));
    expect(r.ingredients).toEqual([]);
    expect(r.steps).toEqual([]);
  });

  it("puts names that start with the search first", () => {
    expect(titles(search("apple").names)).toEqual(["Apple Gems", "Baked Apples"]);
  });

  it("matches part of a word in a name, after whole words", () => {
    // Ham Loaf is the word itself; Graham Bread only contains the letters.
    expect(titles(search("ham").names)).toEqual(["Ham Loaf", "Graham Bread"]);
  });

  it("matches a category", () => {
    expect(titles(search("dessert").names)).toEqual(["Baked Apples", "Indian Pudding"]);
  });

  it("ignores accents, case, punctuation and filler words", () => {
    expect(titles(search("souffle").names)).toEqual(["Soufflé"]);
    expect(titles(search("Recipe for the PEA-soup").names)).toEqual(["Pea Soup"]);
    expect(titles(search("leftover ham").ingredients)).toEqual(["Pea Soup"]);
  });

  it("works before the ingredient text has loaded", () => {
    const namesOnly = createRecipeSearch(INDEX, null);
    expect(titles(namesOnly("apple").names)).toEqual(["Apple Gems", "Baked Apples"]);
    // No spelling guess yet: the word may turn out to be an ingredient.
    expect(namesOnly("buttermlk")).toEqual({
      names: [],
      ingredients: [],
      steps: [],
      correctedQuery: null,
    });
  });
});

describe("createRecipeSearch: ingredients and steps", () => {
  it("finds an ingredient and shows the line that matched", () => {
    const r = search("buttermilk");
    expect(r.ingredients).toEqual([
      { slug: "pancakes", title: "Pancakes", category: "Bread", reason: "1 cup buttermilk" },
    ]);
  });

  it("finds words in the steps and shows that sentence", () => {
    expect(search("buttermilk").steps).toEqual([
      expect.objectContaining({ title: "Peach Pie", reason: "Serve with buttermilk biscuits." }),
    ]);
  });

  it("lists a recipe once, in its best group", () => {
    const r = search("ham");
    expect(titles(r.names)).toContain("Ham Loaf");
    expect(titles(r.ingredients)).toEqual(["Pea Soup"]);
  });

  it("does not match a longer word once the typed word is an ingredient itself", () => {
    expect(titles(search("ham").ingredients)).not.toContain("Meat Sauce"); // hamburg
    expect(titles(search("butter milk").ingredients)).toContain("Pancakes");
  });

  it("matches the start of a word while typing", () => {
    expect(titles(search("molas").ingredients)).toEqual(["Indian Pudding"]);
  });

  it("treats singular and plural as the same word", () => {
    expect(titles(search("egg").ingredients)).toEqual(["Pancakes", "Ham Loaf"]);
    expect(titles(search("peach").names)).toEqual(["Peach Pie"]);
    expect(titles(search("cookies").ingredients)).toEqual([]);
    expect(titles(search("cookies").names)).toEqual(["Macaroons"]);
  });

  it("needs every word, and prefers them on one line", () => {
    const r = search("sour milk");
    expect(titles(r.ingredients)).toEqual(["Graham Bread", "Johnnycake"]);
    expect(r.ingredients[0].reason).toBe("1 cup sour milk");
    expect(r.ingredients[1].reason).toBe("1 cup sour cream · 1 cup milk");
  });

  it("combines a name with an ingredient", () => {
    const r = search("bread milk");
    expect(titles(r.ingredients)).toEqual(["Graham Bread", "Apple Gems", "Johnnycake"]);
    expect(titles(search("graham bread sour").ingredients)).toEqual(["Graham Bread"]);
  });

  it.each([
    ["cornmeal"],
    ["corn meal"],
    ["corn-meal"],
  ])("finds both spellings for %s", (query) => {
    expect(titles(search(query).ingredients).sort()).toEqual(["Indian Pudding", "Johnnycake"]);
  });

  it.each([
    ["coconut", "Macaroons"],
    ["ketchup", "Meat Sauce"],
  ])("knows the book's old spelling for %s", (query, title) => {
    const r = search(query);
    expect(titles(r.ingredients)).toEqual([title]);
    expect(r.correctedQuery).toBeNull();
  });

  it("shortens a long sentence around the match", () => {
    const long =
      "Mix the flour with the sugar and the salt and then add the butter and the nutmeg and stir until it is very smooth and light in colour and texture";
    const [hit] = createRecipeSearch(
      [{ slug: "x", title: "X", category: "Cake" }],
      [{ slug: "x", ingredients: [], instructions: [long] }],
    )("nutmeg").steps;
    expect(hit.reason).toMatch(/^….*nutmeg.*…$/);
    expect(hit.reason!.length).toBeLessThanOrEqual(112);
  });
});

describe("createRecipeSearch: misspellings", () => {
  it.each([
    ["buttermlk", "buttermilk"],
    ["mollases", "molasses"],
    ["aplpe", "apple"],
  ])("corrects %s and says so", (typed, corrected) => {
    const r = search(typed);
    expect(r.correctedQuery).toBe(corrected);
    expect(r.names.length + r.ingredients.length).toBeGreaterThan(0);
  });

  it("does not guess when nothing is close", () => {
    expect(search("zzzzzz")).toEqual({
      names: [],
      ingredients: [],
      steps: [],
      correctedQuery: null,
    });
  });

  it("does not guess when each word exists but no recipe has them all", () => {
    expect(search("catsup molasses").correctedQuery).toBeNull();
  });
});
