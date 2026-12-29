import type { Person } from "./people";

/** The data the page hands down: everyone, and where the ancestor walk starts. */
export interface FamilyData {
  people: Record<string, Person>;
  rootId: string;
}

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

export function yearOf(s?: string): string | null {
  if (!s) return null;
  const m = s.match(/\d{4}/);
  return m ? m[0] : null;
}
