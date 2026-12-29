import type { RecipeIndexEntry, RecipeSearchText } from "@/lib/recipes";

export type RecipeText = RecipeSearchText;

export interface RecipeHit extends RecipeIndexEntry {
  /** The ingredient or sentence that matched; absent for a name match. */
  reason?: string;
}

/** Each recipe appears once, in the first group it qualifies for. */
export interface RecipeSearchResults {
  names: RecipeHit[];
  ingredients: RecipeHit[];
  steps: RecipeHit[];
  /** Set when nothing matched as typed and the spelling was corrected. */
  correctedQuery: string | null;
}

interface Line {
  text: string;
  words: string[];
}

interface Entry {
  hit: RecipeIndexEntry;
  title: string;
  nameLines: Line[];
  ingredients: Line[];
  steps: Line[];
}

interface Term {
  raw: string;
  /** Every spelling that counts as this word. */
  spellings: Set<string>;
}

const FILLER = new Set(
  "a an and for in leftover leftovers of on or recipe recipes the to using with".split(" "),
);

// Today's word -> the word Grandma Hudson's book uses.
const BOOK_SPELLING: Record<string, string> = {
  coconut: "cocoanut",
  gelatin: "gelatine",
  ketchup: "catsup",
  pimento: "pimiento",
};

const REASON_LENGTH = 110;

function toWords(text: string): string[] {
  return (
    text
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .toLowerCase()
      .match(/[a-z0-9]+/g) ?? []
  );
}

function toLine(text: string): Line {
  return { text, words: toWords(text) };
}

function toSentences(step: string): string[] {
  return step.split(/(?<=[.;!?])\s+/);
}

/** The word itself plus its singular and plural forms. */
function wordForms(word: string): string[] {
  const singular = [word];
  if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) {
    singular.push(word.slice(0, -1));
    if (word.endsWith("es")) singular.push(word.slice(0, -2));
    if (word.endsWith("ies")) singular.push(`${word.slice(0, -3)}y`);
  }
  return singular.flatMap((w) => [
    w,
    `${w}s`,
    `${w}es`,
    ...(w.endsWith("y") ? [`${w.slice(0, -1)}ies`] : []),
  ]);
}

function toTerms(words: string[]): Term[] {
  return words.map((raw, i) => {
    const spellings = new Set(wordForms(raw));
    for (const [modern, book] of Object.entries(BOOK_SPELLING)) {
      if (spellings.has(modern)) wordForms(book).forEach((w) => spellings.add(w));
    }
    // "corn meal" also finds "cornmeal".
    if (i > 0) spellings.add(words[i - 1] + raw);
    if (i < words.length - 1) spellings.add(raw + words[i + 1]);
    return { raw, spellings };
  });
}

/** Position of the first word matching the term, or -1. */
function findWord(line: Line, term: Term, allowPrefix: boolean): number {
  return line.words.findIndex(
    (word, i) =>
      term.spellings.has(word) ||
      // "cornmeal" also finds "corn meal".
      (i < line.words.length - 1 && term.spellings.has(word + line.words[i + 1])) ||
      (allowPrefix && word.startsWith(term.raw)),
  );
}

function shorten(line: Line, term: Term, allowPrefix: boolean): string {
  const text = line.text.trim();
  if (text.length <= REASON_LENGTH) return text;
  const chunks = text.split(/\s+/);
  const at = Math.max(
    0,
    chunks.findIndex((c, i) => {
      const words = toWords(`${c} ${chunks[i + 1] ?? ""}`);
      const own = toWords(c).length;
      const found = findWord({ text: c, words }, term, allowPrefix);
      return found >= 0 && found < own;
    }),
  );
  let from = at;
  let to = at + 1;
  let length = chunks[at].length;
  // Grow outwards from the match until the next word would not fit.
  for (let grew = true; grew; ) {
    grew = false;
    if (to < chunks.length && length + 1 + chunks[to].length <= REASON_LENGTH) {
      length += 1 + chunks[to++].length;
      grew = true;
    }
    if (from > 0 && length + 1 + chunks[from - 1].length <= REASON_LENGTH) {
      length += 1 + chunks[--from].length;
      grew = true;
    }
  }
  return `${from > 0 ? "…" : ""}${chunks.slice(from, to).join(" ")}${to < chunks.length ? "…" : ""}`;
}

/** Edits between two words (a swap of neighbours counts as one), up to a limit. */
function distance(a: string, b: string, limit: number): number {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  const rows = [Array.from({ length: b.length + 1 }, (_, j) => j)];
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(
        rows[i - 1][j] + 1,
        row[j - 1] + 1,
        rows[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        row[j] = Math.min(row[j], rows[i - 2][j - 2] + 1);
      }
    }
    if (Math.min(...row) > limit) return limit + 1;
    rows.push(row);
  }
  return rows[a.length][b.length];
}

type Vocabulary = Map<string, number>;

function countWords(lines: Iterable<Line>): Vocabulary {
  const counts: Vocabulary = new Map();
  for (const { words } of lines) {
    for (const w of words) counts.set(w, (counts.get(w) ?? 0) + 1);
  }
  return counts;
}

/**
 * Builds a search over the recipes. Pass `texts` as null while the ingredient
 * text is still loading: names are searched, and no spelling is guessed yet.
 */
export function createRecipeSearch(
  index: RecipeIndexEntry[],
  texts: RecipeText[] | null,
): (query: string) => RecipeSearchResults {
  const textBySlug = new Map(texts?.map((t) => [t.slug, t]));
  const entries: Entry[] = index.map((hit) => {
    const text = textBySlug.get(hit.slug);
    return {
      hit,
      title: toWords(hit.title).join(" "),
      nameLines: [toLine(hit.title), toLine(hit.category)],
      ingredients: (text?.ingredients ?? []).map(toLine),
      steps: (text?.instructions ?? []).flatMap(toSentences).map(toLine),
    };
  });
  const vocabulary = {
    names: countWords(entries.flatMap((e) => e.nameLines)),
    ingredients: countWords(entries.flatMap((e) => e.ingredients)),
    steps: countWords(entries.flatMap((e) => e.steps)),
  };

  /**
   * A word being typed matches by its start ("molas"), but once it is a word
   * the recipes use, only that word counts: "ham" must not list "hamburg".
   */
  function prefixAllowed(term: Term, words: Vocabulary): boolean {
    return term.raw.length > 1 && ![...term.spellings].some((s) => words.has(s));
  }

  /** Lower is better; null when the name does not match every word. */
  function nameRank(entry: Entry, phrase: string, terms: Term[]): number | null {
    const [title, category] = entry.nameLines;
    if (entry.title === phrase) return 0;
    if (`${entry.title} `.startsWith(`${phrase} `)) return 1;
    if (terms.every((t) => findWord(title, t, false) >= 0)) return 2;
    if (terms.every((t) => findWord(title, t, true) >= 0)) return 3;
    if (terms.every((t) => findWord(title, t, true) >= 0 || findWord(category, t, true) >= 0)) {
      return 4;
    }
    if (terms.every((t) => entry.title.includes(t.raw))) return 5;
    return null;
  }

  /** The fewest lines that together contain every term; null if some term is missing. */
  function matchLines(lines: Line[], terms: Term[], words: Vocabulary) {
    const wanted = terms.map((term) => ({ term, prefix: prefixAllowed(term, words) }));
    const reasons: string[] = [];
    let missing = wanted;
    while (missing.length > 0) {
      let best: { line: Line; found: typeof wanted } | null = null;
      for (const line of lines) {
        const found = missing.filter((w) => findWord(line, w.term, w.prefix) >= 0);
        if (found.length > (best?.found.length ?? 0)) best = { line, found };
      }
      if (!best) break;
      const { line, found } = best;
      reasons.push(shorten(line, found[0].term, found[0].prefix));
      missing = missing.filter((w) => !found.includes(w));
    }
    return { reasons, missing: missing.map((w) => w.term) };
  }

  function run(phrase: string, terms: Term[]): Omit<RecipeSearchResults, "correctedQuery"> {
    type Ranked = { rank: number; hit: RecipeHit };
    const names: Ranked[] = [];
    const ingredients: Ranked[] = [];
    const steps: Ranked[] = [];

    for (const entry of entries) {
      const rank = nameRank(entry, phrase, terms);
      if (rank !== null) {
        names.push({ rank, hit: entry.hit });
        continue;
      }
      const group = { ingredients, steps };
      for (const field of ["ingredients", "steps"] as const) {
        // One line with every word ("1 cup sour milk") beats words spread
        // over the name and several lines.
        const all = matchLines(entry[field], terms, vocabulary[field]);
        if (all.missing.length === 0 && all.reasons.length === 1) {
          group[field].push({ rank: 0, hit: { ...entry.hit, reason: all.reasons[0] } });
          break;
        }
        let rest = matchLines(entry.nameLines, terms, vocabulary.names).missing;
        if (field === "steps") {
          rest = matchLines(entry.ingredients, rest, vocabulary.ingredients).missing;
        }
        const { reasons, missing } = matchLines(entry[field], rest, vocabulary[field]);
        if (missing.length === 0 && reasons.length > 0) {
          group[field].push({
            rank: reasons.length,
            hit: { ...entry.hit, reason: reasons.join(" · ") },
          });
          break;
        }
      }
    }

    // Array sort is stable, so equal ranks stay in book order.
    const ordered = (list: Ranked[]) => list.sort((a, b) => a.rank - b.rank).map((r) => r.hit);
    return { names: ordered(names), ingredients: ordered(ingredients), steps: ordered(steps) };
  }

  function correct(words: string[]): string[] | null {
    const known = new Map<string, number>();
    for (const vocab of Object.values(vocabulary)) {
      for (const [w, n] of vocab) known.set(w, (known.get(w) ?? 0) + n);
    }
    let changed = false;
    const corrected: string[] = [];
    for (const { raw: word, spellings } of toTerms(words)) {
      const isKnown = [...known.keys()].some((k) => spellings.has(k) || k.startsWith(word));
      if (isKnown) {
        corrected.push(word);
        continue;
      }
      const limit = word.length < 4 ? 0 : word.length < 8 ? 1 : 2;
      let best: { word: string; d: number; n: number } | null = null;
      for (const [k, n] of known) {
        if (k.length < 3) continue;
        const d = distance(word, k, limit);
        if (d <= limit && (!best || d < best.d || (d === best.d && n > best.n))) {
          best = { word: k, d, n };
        }
      }
      if (!best) return null;
      corrected.push(best.word);
      changed = true;
    }
    return changed ? corrected : null;
  }

  return (query) => {
    const typed = toWords(query);
    if (typed.length === 0) {
      return { names: index, ingredients: [], steps: [], correctedQuery: null };
    }
    const meaningful = typed.filter((w) => !FILLER.has(w));
    const words = meaningful.length > 0 ? meaningful : typed;

    const results = run(typed.join(" "), toTerms(words));
    const empty =
      results.names.length + results.ingredients.length + results.steps.length === 0;
    if (!empty || !texts) return { ...results, correctedQuery: null };

    const corrected = correct(words);
    if (!corrected) return { ...results, correctedQuery: null };
    const correctedQuery = corrected.join(" ");
    return { ...run(correctedQuery, toTerms(corrected)), correctedQuery };
  };
}
