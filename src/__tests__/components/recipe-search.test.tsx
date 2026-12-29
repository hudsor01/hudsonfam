import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { RecipeSearch } from "@/components/public/recipe-search";
import { server } from "../mocks/server";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const URL_PATH = "*/api/recipes/search-text";
const INDEX = [
  { slug: "pancakes", title: "Pancakes", category: "Bread" },
  { slug: "milk-toast", title: "Milk Toast", category: "Bread" },
];
const TEXTS = [
  { slug: "pancakes", ingredients: ["1 cup buttermilk", "1 cup milk"], instructions: ["Beat."] },
  { slug: "milk-toast", ingredients: ["1 cup milk"], instructions: ["Toast the bread slowly."] },
];

let requests = 0;
beforeEach(() => {
  push.mockReset();
  requests = 0;
  server.use(
    http.get(URL_PATH, () => {
      requests++;
      return HttpResponse.json(TEXTS);
    }),
  );
});

const openSearch = () => fireEvent.click(screen.getByRole("button", { name: "Search recipes" }));
const type = (value: string) =>
  fireEvent.change(screen.getByRole("combobox"), { target: { value } });

describe("RecipeSearch", () => {
  it("downloads the ingredient text only when search opens, and once", async () => {
    render(<RecipeSearch index={INDEX} />);
    await new Promise((r) => setTimeout(r, 20));
    expect(requests).toBe(0);

    openSearch();
    type("buttermilk");
    await screen.findByText("Ingredient: 1 cup buttermilk");
    fireEvent.keyDown(screen.getByRole("combobox"), { key: "Escape" });
    openSearch();
    type("buttermilk");
    await screen.findByText("Ingredient: 1 cup buttermilk");
    expect(requests).toBe(1);
  });

  it("lists name matches first, then ingredient matches", async () => {
    render(<RecipeSearch index={INDEX} />);
    openSearch();
    type("milk");
    await screen.findByText("Ingredient: 1 cup milk");
    const rows = screen.getAllByRole("option");
    expect(rows.map((r) => within(r).getByTestId("recipe-title").textContent)).toEqual([
      "Milk Toast",
      "Pancakes",
    ]);
    expect(rows[0]).toHaveAttribute("aria-selected", "true");
  });

  it("opens the chosen recipe", async () => {
    render(<RecipeSearch index={INDEX} />);
    openSearch();
    type("slowly");
    fireEvent.click(await screen.findByText("Step: Toast the bread slowly."));
    expect(push).toHaveBeenCalledWith("/recipes/milk-toast");
  });

  it("says when a spelling was corrected, and when nothing matches", async () => {
    render(<RecipeSearch index={INDEX} />);
    openSearch();
    type("buttermlk");
    expect(await screen.findByText(/Showing results for/)).toHaveTextContent("buttermilk");
    type("zzzzzz");
    expect(await screen.findByText("No recipes found.")).toBeInTheDocument();
  });

  it("still finds names when the download fails, says so, and tries again on reopen", async () => {
    server.use(http.get(URL_PATH, () => new HttpResponse(null, { status: 500 }), { once: true }));
    render(<RecipeSearch index={INDEX} />);
    openSearch();
    expect(await screen.findByText(/only looking at names/)).toBeInTheDocument();
    type("toast");
    expect(screen.getByText("Milk Toast")).toBeInTheDocument();

    fireEvent.keyDown(screen.getByRole("combobox"), { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("combobox")).not.toBeInTheDocument());
    openSearch();
    type("buttermilk");
    expect(await screen.findByText("Ingredient: 1 cup buttermilk")).toBeInTheDocument();
  });

  it("goes back to the full list in book order when the box is cleared", async () => {
    render(<RecipeSearch index={INDEX} />);
    openSearch();
    type("milk");
    await screen.findByText("Ingredient: 1 cup milk");
    type("");
    expect(screen.getAllByTestId("recipe-title").map((e) => e.textContent)).toEqual([
      "Pancakes",
      "Milk Toast",
    ]);
  });

  it("limits long ingredient lists and says how many there are", async () => {
    const many = Array.from({ length: 60 }, (_, i) => ({
      slug: `r${i}`,
      title: `Number ${i}`,
      category: "Cake",
    }));
    server.use(
      http.get(URL_PATH, () =>
        HttpResponse.json(
          many.map(({ slug }) => ({ slug, ingredients: ["2 eggs"], instructions: [] })),
        ),
      ),
    );
    render(<RecipeSearch index={many} />);
    openSearch();
    type("egg");
    expect(await screen.findByText(/first 50 of 60/)).toBeInTheDocument();
    expect(screen.getAllByRole("option")).toHaveLength(50);
  });
});
