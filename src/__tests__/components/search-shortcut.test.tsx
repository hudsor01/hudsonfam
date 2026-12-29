import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { CommandPalette } from "@/components/command-palette";
import { RecipeSearch } from "@/components/public/recipe-search";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

const INDEX = [{ slug: "apple-gems", title: "Apple Gems", category: "Bread" }];
const PAGE_MENU = "Type a page name...";
const RECIPES = "Search by name or ingredient…";

function pressShortcut() {
  fireEvent.keyDown(document.activeElement ?? document.body, { key: "k", metaKey: true });
}

describe("Cmd+K shortcut", () => {
  beforeEach(() => {
    // Opening search downloads the ingredient text; not under test here.
    vi.spyOn(globalThis, "fetch").mockReturnValue(new Promise(() => {}));
  });

  afterEach(() => vi.restoreAllMocks());

  it("opens the page menu when the page has no recipe search", () => {
    render(<CommandPalette />);
    pressShortcut();
    expect(screen.getByPlaceholderText(PAGE_MENU)).toBeInTheDocument();
  });

  // The page menu is always mounted, so its listener is added first after a
  // client navigation and second on a direct page load.
  it.each([
    ["page menu mounted first", true],
    ["recipe search mounted first", false],
  ])("opens and closes only the recipe search (%s)", (_name, menuFirst) => {
    const menu = <CommandPalette key="menu" />;
    const recipes = <RecipeSearch key="recipes" index={INDEX} />;
    render(<>{menuFirst ? [menu, recipes] : [recipes, menu]}</>);

    pressShortcut();
    expect(screen.getByPlaceholderText(RECIPES)).toBeInTheDocument();
    expect(screen.queryByPlaceholderText(PAGE_MENU)).not.toBeInTheDocument();

    pressShortcut();
    expect(screen.queryByPlaceholderText(RECIPES)).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText(PAGE_MENU)).not.toBeInTheDocument();
  });
});
