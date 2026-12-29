import { cacheLife } from "next/cache";
import { getRecipeSearchText } from "@/lib/recipes";

// Recipes change only with a deployment, so this is built once as a static file.
async function readSearchText() {
  "use cache";
  cacheLife("max");
  return getRecipeSearchText();
}

export async function GET() {
  return Response.json(await readSearchText());
}
