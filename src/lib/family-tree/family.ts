import type { Person } from "./people";
import { NODE_W, NODE_H, type FamilyData } from "./tree";

/**
 * The whole-family layout.
 *
 * The chart is drawn top-down: the earliest traceable generation across the
 * top, the youngest along the bottom. It is built in two passes, because the
 * two halves of the tree have different shapes and need different algorithms.
 *
 * Pass one lays out Richard's ancestors. That half is a binary tree — at most
 * one father and one mother each — walked upward from Richard. The earliest
 * ancestors take the next free column and each child sits at the midpoint of
 * its parents, which is a tidy layout with no crossings. Flipped on its head,
 * the oldest generation ends up at the top and Richard, the midpoint of
 * everyone above him, near the bottom middle.
 *
 * Pass two lays out the living branches — the aunts and uncles, cousins,
 * siblings, nieces and nephews who descend from a couple in that spine. This
 * half fans downward instead of upward, so it gets its own tidy pass in which
 * every parent's slot is as wide as its own descendants need. Spacing siblings
 * a fixed distance apart instead would be wrong: a childless aunt and an uncle
 * with five children would get the same room, the wide subtree would collide
 * with its neighbour, and shoving the overlap sideways afterwards would leave
 * parents hanging over other people's children.
 */

export interface FamilyNode {
  person: Person;
  /** 0 is the top row of the chart. */
  depth: number;
  x: number;
  y: number;
  /** Parents drawn above this person. */
  parents: string[];
  isAncestor: boolean;
  isRoot: boolean;
  /** "Grandfather", "Cousin", "Niece or nephew" — relative to Richard. */
  relation: string;
}

const COL_W = NODE_W + 44;
const ROW_H = NODE_H + 76; // room for the couple line and the sibling bar
/** Extra breathing room between two sibling subtrees. */
const SUB_GAP = COL_W * 0.32;

function childrenOf(PEOPLE: FamilyData["people"]): Map<string, string[]> {
  const kids = new Map<string, string[]>();
  for (const p of Object.values(PEOPLE)) {
    for (const parent of [p.father, p.mother]) {
      if (!parent || !PEOPLE[parent]) continue;
      const list = kids.get(parent) ?? [];
      if (!list.includes(p.id)) list.push(p.id);
      kids.set(parent, list);
    }
  }
  const year = (id: string) => {
    const m = PEOPLE[id]?.birth?.match(/\d{4}/);
    return m ? Number(m[0]) : Number.POSITIVE_INFINITY;
  };
  for (const [k, list] of kids) {
    list.sort((a, b) => year(a) - year(b) || PEOPLE[a].name.localeCompare(PEOPLE[b].name));
    kids.set(k, list);
  }
  return kids;
}

function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

/** Relationship to Richard for someone directly above him. */
function ancestorRelation(gen: number, sex: Person["sex"]): string {
  if (gen === 0) return "You";
  const parent = sex === "M" ? "father" : sex === "F" ? "mother" : "parent";
  if (gen === 1) return sex === "M" ? "Father" : sex === "F" ? "Mother" : "Parent";
  if (gen === 2) return `Grand${parent}`;
  if (gen === 3) return `Great-grand${parent}`;
  // Generation 4 is the great-great-grandparent, which genealogy writes as the
  // 2nd great-grandparent — so the count starts at two, not one.
  return `${ordinal(gen - 2)} great-grand${parent}`;
}

/**
 * Work out what to call someone hanging off the spine, from what their parent
 * is to Richard. Where the sources do not give a sex, the label stays neutral.
 */
function derivedRelation(parentRelation: string, parentGen: number, sex: Person["sex"]): string {
  const pick = (m: string, f: string, n: string) => (sex === "M" ? m : sex === "F" ? f : n);

  // Child of one of Richard's ancestors: a sibling, an aunt or uncle, and so on.
  if (parentGen === 1) return pick("Brother", "Sister", "Sibling");
  if (parentGen === 2) return pick("Uncle", "Aunt", "Aunt or uncle");
  if (parentGen === 3) return pick("Great-uncle", "Great-aunt", "Great-aunt or uncle");
  if (parentGen > 3) {
    return `${ordinal(parentGen - 2)} great-${pick("uncle", "aunt", "aunt or uncle")}`;
  }

  // Child of someone already off the spine.
  if (/^(Brother|Sister|Sibling)$/.test(parentRelation)) {
    return pick("Nephew", "Niece", "Niece or nephew");
  }
  if (/^(Uncle|Aunt|Aunt or uncle)$/.test(parentRelation)) return "Cousin";
  if (parentRelation === "Cousin") return "First cousin once removed";
  if (/cousin once removed$/.test(parentRelation)) return "First cousin twice removed";
  if (/^(Nephew|Niece|Niece or nephew)$/.test(parentRelation)) {
    return pick("Great-nephew", "Great-niece", "Great-niece or nephew");
  }
  if (/great-(uncle|aunt)/.test(parentRelation)) return "Cousin";
  return "Family";
}

export type FamilyLayout = ReturnType<typeof buildFamilyLayout>;

export function buildFamilyLayout(
  { people: PEOPLE, rootId: ROOT_ID }: FamilyData,
  maxAncestorGen = 99,
) {
  const kids = childrenOf(PEOPLE);

  // ---- Pass one: the ancestor spine, as a tidy binary tree. ----
  const anc = new Map<string, { gen: number; col: number }>();
  let nextCol = 0;

  function walkUp(id: string, gen: number): number {
    const p = PEOPLE[id];
    if (!p) return 0;
    const atLimit = gen >= maxAncestorGen;
    const f = !atLimit && p.father && PEOPLE[p.father] ? p.father : undefined;
    const m = !atLimit && p.mother && PEOPLE[p.mother] ? p.mother : undefined;

    let col: number;
    if (!f && !m) {
      col = nextCol;
      nextCol += 1;
    } else {
      const cols: number[] = [];
      if (f) cols.push(walkUp(f, gen + 1));
      if (m) cols.push(walkUp(m, gen + 1));
      col = cols.reduce((a, b) => a + b, 0) / cols.length;
    }
    anc.set(id, { gen, col });
    return col;
  }
  walkUp(ROOT_ID, 0);

  const topGen = Math.max(...[...anc.values()].map((a) => a.gen));
  const placed = new Map<string, FamilyNode>();

  const makeNode = (
    person: Person,
    depth: number,
    x: number,
    isAncestor: boolean,
    relation: string,
  ): FamilyNode => ({
    person,
    depth,
    x,
    y: 0,
    parents: [person.father, person.mother].filter(
      (p): p is string => Boolean(p) && (anc.has(p!) || placed.has(p!)),
    ),
    isAncestor,
    isRoot: person.id === ROOT_ID,
    relation,
  });

  for (const [id, { gen, col }] of anc) {
    const person = PEOPLE[id];
    placed.set(id, makeNode(person, topGen - gen, col * COL_W, true, ancestorRelation(gen, person.sex)));
  }

  // ---- Pass two: tidy descendant subtrees hanging off the spine. ----
  // Oldest first, so laying out a couple's descendants covers everyone below
  // them in one go and no subtree is laid out twice.
  const ancIds = new Set(anc.keys());
  const done = new Set<string>();
  const spineOldestFirst = [...anc.entries()].sort((a, b) => b[1].gen - a[1].gen).map(([id]) => id);

  for (const parentId of spineOldestFirst) {
    if (done.has(parentId)) continue;
    const childIds = kids.get(parentId) ?? [];
    if (!childIds.some((c) => !ancIds.has(c))) continue; // nothing new below here

    const pos = new Map<string, { depth: number; x: number }>();
    let cursor = 0;

    // A plain left-to-right run works until one sibling carries a subtree far
    // larger than the others. Middleton Moak Sr.'s line runs all the way down
    // to the present, so laying his brothers and sisters out around it in
    // birth order threw them thousands of pixels apart, with the bar joining
    // them spanning the whole chart. Childless siblings are therefore tucked
    // in beside the sibling that carries the line, keeping birth order on
    // either side of it.
    const hasKids = (id: string) => (kids.get(id) ?? []).length > 0;
    const placeSiblings = (ids: string[], depth: number): number[] => {
      const heavy = ids.filter(hasKids);
      const light = ids.filter((id) => !hasKids(id));

      if (!heavy.length || !light.length) {
        const xs: number[] = [];
        ids.forEach((id, i) => {
          if (i > 0) cursor += SUB_GAP;
          xs.push(place(id, depth));
        });
        return xs;
      }

      heavy.forEach((id, i) => {
        if (i > 0) cursor += SUB_GAP;
        place(id, depth);
      });

      const anchorId = heavy[0];
      const anchorX = pos.get(anchorId)!.x;
      const rank = (id: string) => ids.indexOf(id);
      const before = light.filter((id) => rank(id) < rank(anchorId)).reverse();
      const after = light.filter((id) => rank(id) > rank(anchorId));
      before.forEach((id, i) => pos.set(id, { depth, x: anchorX - (i + 1) * COL_W }));
      after.forEach((id, i) => pos.set(id, { depth, x: anchorX + (i + 1) * COL_W }));

      return ids.map((id) => pos.get(id)!.x);
    };
    const place = (id: string, depth: number): number => {
      const ch = kids.get(id) ?? [];
      let x: number;
      if (!ch.length) {
        x = cursor;
        cursor += COL_W;
      } else {
        const xs = placeSiblings(ch, depth + 1);
        x = (xs[0] + xs[xs.length - 1]) / 2;
      }
      pos.set(id, { depth, x });
      return x;
    };

    const parentDepth = placed.get(parentId)!.depth;
    const topXs = placeSiblings(childIds, parentDepth + 1);

    // Hang the subtree under the couple, not under one parent alone.
    const parentsHere = [PEOPLE[childIds[0]].father, PEOPLE[childIds[0]].mother]
      .filter((p): p is string => Boolean(p) && placed.has(p!))
      .map((p) => placed.get(p)!.x + NODE_W / 2);
    const target = parentsHere.reduce((a, b) => a + b, 0) / parentsHere.length - NODE_W / 2;
    const shift = target - (topXs[0] + topXs[topXs.length - 1]) / 2;

    // Walk the subtree in reading order so each relation is derived from a
    // parent whose own relation is already known.
    const queue = [...childIds];
    while (queue.length) {
      const id = queue.shift()!;
      const at = pos.get(id)!;
      const existing = placed.get(id);
      if (existing) {
        existing.x = at.x + shift; // an ancestor; the descendant pass owns its x now
      } else {
        const person = PEOPLE[id];
        const parentNode =
          placed.get(person.father ?? "") ?? placed.get(person.mother ?? "");
        const parentGen = anc.get(parentNode?.person.id ?? "")?.gen ?? -1;
        placed.set(
          id,
          makeNode(
            person,
            at.depth,
            at.x + shift,
            false,
            derivedRelation(parentNode?.relation ?? "", parentGen, person.sex),
          ),
        );
      }
      done.add(id);
      queue.push(...(kids.get(id) ?? []));
    }
  }

  // ---- Safety net: separate anything that still overlaps in a row. ----
  // Both passes are overlap-free on their own; this only matters where a
  // descendant row happens to reach into a row the spine also occupies.
  const rows = new Map<number, FamilyNode[]>();
  for (const n of placed.values()) {
    const row = rows.get(n.depth) ?? [];
    row.push(n);
    rows.set(n.depth, row);
  }
  for (const row of rows.values()) {
    row.sort((a, b) => a.x - b.x);
    for (let i = 1; i < row.length; i += 1) {
      if (row[i].x - row[i - 1].x < COL_W) row[i].x = row[i - 1].x + COL_W;
    }
  }

  // ---- Normalise to a positive canvas and set pixel coordinates. ----
  const nodes = [...placed.values()];
  const minX = Math.min(...nodes.map((n) => n.x));
  for (const n of nodes) {
    n.x -= minX;
    n.y = n.depth * ROW_H;
  }

  const byId = new Map(nodes.map((n) => [n.person.id, n]));
  const width = Math.max(...nodes.map((n) => n.x)) + NODE_W;
  const height = Math.max(...nodes.map((n) => n.y)) + NODE_H;
  const depths = Math.max(...nodes.map((n) => n.depth)) + 1;

  return { nodes, byId, width, height, depths, topGen };
}
