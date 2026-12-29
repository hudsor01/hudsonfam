import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";

const ROW_HEIGHT = 44;
const TITLES = ["Chocolate Beverages", "Filled Pineapple Cookies", "Apple Gems", "Apple Allies"];

function rowIndex(el: Element) {
  return Array.from(document.querySelectorAll("[cmdk-item]")).indexOf(el);
}

// happy-dom has no layout, so stand in for the browser: scrolling a row into
// view moves the list to that row's position.
beforeEach(() => {
  vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(function (this: Element) {
    const list = this.closest<HTMLElement>("[cmdk-list]");
    if (list) list.scrollTop = Math.max(0, rowIndex(this)) * ROW_HEIGHT;
  });
});
afterEach(() => vi.restoreAllMocks());

function renderSearch() {
  render(
    <Command>
      <CommandInput placeholder="Search" />
      <CommandList>
        <CommandGroup heading="Recipes">
          {TITLES.map((title) => (
            <CommandItem key={title} value={title}>
              {title}
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </Command>,
  );
  return { input: screen.getByPlaceholderText("Search"), list: screen.getByRole("listbox") };
}

describe("CommandList scroll position", () => {
  it("shows the best match first when the search text changes", () => {
    const { input, list } = renderSearch();
    // "Chocolate Beverages" starts selected and still matches "a", but sorts
    // lower. cmdk 1.1.1 scrolls to it instead of to the new best match.
    fireEvent.change(input, { target: { value: "a" } });

    const selected = screen.getByRole("option", { selected: true });
    expect(selected).toHaveTextContent("Apple Gems");
    expect(rowIndex(selected)).toBe(0);
    expect(list.scrollTop).toBe(0);
  });

  it("still scrolls to the selected row on arrow keys", () => {
    const { input, list } = renderSearch();
    fireEvent.change(input, { target: { value: "a" } });
    fireEvent.keyDown(input, { key: "End" });

    const selected = screen.getByRole("option", { selected: true });
    expect(rowIndex(selected)).toBeGreaterThan(0);
    expect(list.scrollTop).toBe(rowIndex(selected) * ROW_HEIGHT);
  });
});
