// Draws the pictures shown when a page is shared (public/share/*.png).
// Run after changing the words or the theme: bun scripts/share-cards.mjs
import { mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const ROOT = path.join(import.meta.dirname, "..");
const css = readFileSync(path.join(ROOT, "src/styles/globals.css"), "utf8");
const token = (name) => css.match(new RegExp(`\\n  --${name}: (#[0-9a-f]{6});`))[1];

const CARDS = {
  home: ["Est. 1934 • Texas", "The Hudson Family", "Recipes, family photos and moments that matter"],
  recipes: ["The Hudson Family", "Grandma Hudson’s Recipes", "Typed out clear and easy to read"],
  photos: ["The Hudson Family", "Family Photos", "Moments from our corner of the world"],
  tree: ["The Hudson Family", "Hudson Family Tree", "The family through the generations"],
};

mkdirSync(path.join(ROOT, "public/share"), { recursive: true });
for (const [name, [kicker, title, line]] of Object.entries(CARDS)) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" text-anchor="middle">
  <rect width="1200" height="630" fill="${token("background")}"/>
  <rect x="36" y="36" width="1128" height="558" rx="20" fill="${token("card")}" stroke="${token("border")}" stroke-width="3"/>
  <text x="604" y="205" font-family="Helvetica" font-size="28" letter-spacing="8" fill="${token("gold")}">${kicker.toUpperCase()}</text>
  <text x="600" y="330" font-family="Georgia" font-size="78" fill="${token("foreground")}">${title}</text>
  <rect x="540" y="378" width="120" height="4" fill="${token("primary")}"/>
  <text x="600" y="456" font-family="Georgia" font-style="italic" font-size="36" fill="${token("muted-foreground")}">${line}</text>
</svg>`;
  await sharp(Buffer.from(svg)).png({ palette: true }).toFile(path.join(ROOT, `public/share/${name}.png`));
}
