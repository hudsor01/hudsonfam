import { NODE_W, NODE_H, type FamilyData } from "@/lib/family-tree/tree";
import type { FamilyLayout, FamilyNode } from "@/lib/family-tree/family";

/** Where the chart is: its offset on screen, and its zoom. */
export interface View {
  x: number;
  y: number;
  k: number;
}

/** What the chart has to remember between visits, besides where it is. */
export interface ChartTrack {
  /** What the view follows: the opening view or Fit, until the reader moves the chart. */
  mode: "opening" | "fit" | "moved";
  /** The layout on screen before the latest change of depth. */
  drawn: FamilyLayout | null;
  /** The last selected person brought into view. */
  revealed: string | null;
  /** The copy of the tree the chart last drew. */
  people: FamilyData["people"] | null;
}

export const START_VIEW: View = { x: 0, y: 0, k: 1 };
export const START_TRACK: ChartTrack = { mode: "opening", drawn: null, revealed: null, people: null };

const PAD = 40;
export const MIN_READABLE_K = 0.55;
/** The opening view may shrink this far to get every generation on screen. */
const MIN_OPENING_K = 0.45;
/** Leaves room for the "Parents" buttons above the top row. */
const OPENING_PAD = 24;
/** The least room between a card and the side of the screen for it to count as whole. */
const SIDE_PAD = 8;
/** How far from the middle the opening view may go to cut fewer cards: about one card. */
const MAX_SHIFT = NODE_W + 44;

export function cardInView(v: View, node: FamilyNode, w: number, h: number) {
  const left = v.x + node.x * v.k;
  const top = v.y + node.y * v.k;
  return left >= 0 && top >= 0 && left + NODE_W * v.k <= w && top + NODE_H * v.k <= h;
}

export function centredOn(k: number, node: Pick<FamilyNode, "x" | "y">, w: number, h: number): View {
  return { k, x: w / 2 - (node.x + NODE_W / 2) * k, y: h / 2 - (node.y + NODE_H / 2) * k };
}

/** The whole tree, however small. */
export function fitView(layout: FamilyLayout, w: number, h: number): View {
  const k = Math.min((w - PAD * 2) / layout.width, (h - PAD * 2) / layout.height, 1);
  return { x: (w - layout.width * k) / 2, y: (h - layout.height * k) / 2, k };
}

/**
 * The tree is far too wide to show legibly on one screen, so it opens near the
 * middle, with the oldest generation across the top and, where the screen is
 * tall enough, the newest along the bottom. On a phone only a few cards fit:
 * it settles where the most of them are whole and the fewest are cut.
 */
export function openingView(layout: FamilyLayout, w: number, h: number): View {
  const whole = fitView(layout, w, h);
  if (whole.k >= MIN_READABLE_K) return whole;
  const tall = (h - OPENING_PAD * 2) / layout.height;
  const most = Math.min(MIN_READABLE_K, Math.max(MIN_OPENING_K, tall));

  const middle = layout.width / 2;
  let best = { score: Number.NEGATIVE_INFINITY, k: most, left: middle - w / 2 / most };
  for (let k = most; k > MIN_OPENING_K - 0.001; k -= 0.01) {
    const centred = middle - w / 2 / k;
    const pad = SIDE_PAD / k;
    // It can only improve where a card lines up with one side or the other.
    const lefts = layout.nodes.flatMap((n) => [n.x - pad, n.x + NODE_W + pad - w / k]);
    for (const left of [centred, ...lefts]) {
      const shift = Math.abs(left - centred);
      if (shift > MAX_SHIFT) continue;
      let shown = 0;
      let cut = 0;
      for (const { x } of layout.nodes) {
        if (x >= left + pad - 0.5 && x + NODE_W <= left + w / k - pad + 0.5) shown += 1;
        else if (x + NODE_W > left && x < left + w / k) cut += 1;
      }
      const score = shown * 100 - cut * 10 - shift / MAX_SHIFT - (most - k) * 10;
      if (score > best.score) best = { score, k, left };
    }
  }
  const { k, left } = best;
  return { x: -left * k, y: Math.max(OPENING_PAD, (h - layout.height * k) / 2), k };
}
