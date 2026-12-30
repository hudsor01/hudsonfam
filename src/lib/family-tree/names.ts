const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f'\u2019]/g, "")
    .toLowerCase();

/** Whether every word typed is somewhere in these names, in any order. Accents and punctuation don't count. */
export function matchesNames(query: string, names: (string | undefined)[]): boolean {
  const text = plain(names.filter(Boolean).join(" "));
  return plain(query)
    .split(/[^\p{L}\p{N}]+/u)
    .every((word) => text.includes(word));
}
