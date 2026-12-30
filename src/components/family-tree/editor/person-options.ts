import type { People } from "@/lib/family-tree/edit";
import { lifespan } from "@/lib/family-tree/tree";
import type { PersonOption } from "./parent-picker";

/** Everyone who could be chosen as a parent, by name. */
export function personOptions(people: People, exclude?: string): PersonOption[] {
  return Object.values(people)
    .filter((p) => p.id !== exclude)
    .map((p) => ({
      id: p.id,
      name: p.name,
      dates: lifespan(p),
      names: [p.name, p.birthName, p.nickname].filter(Boolean).join(" "),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
