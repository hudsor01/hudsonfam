import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ readdir: vi.fn(), readFile: vi.fn() }));
vi.mock("fs/promises", () => ({ default: mocks }));

import { GET } from "@/app/api/recipes/search-text/route";

const file = (title: string, status: string) => `---
title: ${title}
category: Bread
status: ${status}
contributor: Someone
reviewNotes: ["private note"]
ingredients: ["1 cup milk"]
instructions: ["Stir."]
---
Family story`;

describe("GET /api/recipes/search-text", () => {
  beforeEach(() => {
    mocks.readdir.mockResolvedValue(["a.mdx", "b.mdx", "_TEMPLATE.mdx"]);
    mocks.readFile.mockImplementation(async (p: string) =>
      p.endsWith("a.mdx") ? file("A", "published") : file("B", "draft"),
    );
  });

  it("returns only published recipes, and only their ingredients and steps", async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([
      { slug: "a", ingredients: ["1 cup milk"], instructions: ["Stir."] },
    ]);
  });
});
