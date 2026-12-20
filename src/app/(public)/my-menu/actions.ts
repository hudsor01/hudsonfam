"use server";

import { getRecipeBySlug } from "@/lib/recipes";
import { sanitizeMenuSlugs } from "@/lib/menu-limits";
import { menuSlugsSchema } from "@/lib/schemas";

/**
 * Slim recipe shape for the printable menu — just what a cook needs on paper.
 * The menu lives in localStorage as {slug,title,category} only, so the full
 * ingredients/instructions (server-side MDX) are fetched on demand for the
 * picked slugs when the user opens /my-menu, so printing yields cookable recipes.
 */
export interface MenuRecipe {
  slug: string;
  title: string;
  category: string;
  servings: string | null;
  prepTime: string | null;
  cookTime: string | null;
  ingredients: string[];
  instructions: string[];
}

/**
 * Resolve full recipe details for the given menu slugs (picked items only — not
 * the whole 1,000-recipe corpus). Slugs come from client localStorage, so each
 * is validated by getRecipeBySlug (path-traversal guarded). Malformed entries
 * (non-string, empty, over 200 chars) are dropped one by one, so a single bad
 * slug never empties the menu; only a raw list above MENU_RAW_MAX is rejected.
 * Unknown/draft slugs are dropped. Order follows the input.
 */
export async function getMenuRecipes(slugs: string[]): Promise<MenuRecipe[]> {
  const parsed = menuSlugsSchema.safeParse(slugs);
  if (!parsed.success) return [];

  const unique = sanitizeMenuSlugs(parsed.data);
  const resolved = await Promise.all(unique.map((s) => getRecipeBySlug(s)));

  const bySlug = new Map<string, MenuRecipe>();
  for (const r of resolved) {
    if (!r) continue;
    bySlug.set(r.slug, {
      slug: r.slug,
      title: r.frontmatter.title,
      category: r.frontmatter.category,
      servings: r.frontmatter.servings ?? null,
      prepTime: r.frontmatter.prepTime ?? null,
      cookTime: r.frontmatter.cookTime ?? null,
      ingredients: r.frontmatter.ingredients,
      instructions: r.frontmatter.instructions,
    });
  }

  return unique
    .map((s) => bySlug.get(s))
    .filter((x): x is MenuRecipe => x !== undefined);
}
