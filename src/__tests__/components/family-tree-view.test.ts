import { describe, expect, it } from "vitest";
import { cardInView, openingView } from "@/components/family-tree/view";
import { buildFamilyLayout } from "@/lib/family-tree/family";
import { PEOPLE } from "@/lib/family-tree/people";
import { ROOT_ID } from "@/lib/family-tree/tree";

const layout = buildFamilyLayout({ people: PEOPLE, rootId: ROOT_ID }, 1);

describe("the opening view of the family tree", () => {
  it.each([
    ["a small phone", 327, 285, 5],
    ["a phone", 342, 387, 5],
    ["a large phone", 382, 462, 5],
    ["a tablet", 720, 800, 9],
    ["a computer", 1390, 750, 9],
  ])("shows whole cards on %s, at a size that can be read", (_screen, w, h, whole) => {
    const v = openingView(layout, w, h);
    expect(layout.nodes.filter((n) => cardInView(v, n, w, h)).length).toBeGreaterThanOrEqual(whole);
    expect(v.k).toBeGreaterThanOrEqual(0.44);
  });
});
