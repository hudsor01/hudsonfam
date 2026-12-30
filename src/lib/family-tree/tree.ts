import type { Person } from "./people";

/** The data the page hands down: everyone, and where the ancestor walk starts. */
export interface FamilyData {
  people: Record<string, Person>;
  rootId: string;
}

/** Where the ancestor walk starts. The chart cannot be drawn without this person. */
export const ROOT_ID = "richard-jr";

/** The person the In Memory page (/richard-hudson-sr) is about. */
export const MEMORIAL_ID = "richard-sr";
export const MEMORIAL_PATH = "/richard-hudson-sr";

/** Link that opens the tree with someone's details showing. */
export const personHref = (id: string) => `/family-tree?person=${encodeURIComponent(id)}`;

export const NODE_W = 212;
export const NODE_H = 68;

export function lifespan(p: Person): string {
  const b = yearOf(p.birth);
  const d = yearOf(p.death);
  if (b && d) return `${b}\u2013${d}`;
  // An open range reads the same whether the person is alive or the death
  // simply was never recorded, which is the genealogical convention.
  if (b) return `${b}\u2013`;
  if (d) return `\u2013${d}`;
  // Nothing known either way: say nothing. An empty line leaves the name to
  // stand on its own; every caller below checks for the empty string rather
  // than printing a stray separator around it.
  return "";
}

/** Everyone they had children with, who may or may not have been a spouse. */
export function partnersOf(people: FamilyData["people"], id: string): Person[] {
  const children = Object.values(people).filter((c) => c.father === id || c.mother === id);
  return [...new Set(children.flatMap((c) => [c.father, c.mother]))]
    .filter((x): x is string => Boolean(x) && x !== id && Boolean(people[x!]))
    .map((x) => people[x]);
}

export function yearOf(s?: string): string | null {
  if (!s) return null;
  const m = s.match(/\d{4}/);
  return m ? m[0] : null;
}
