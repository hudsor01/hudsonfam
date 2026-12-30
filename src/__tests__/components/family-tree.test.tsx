import { act, fireEvent, render, screen } from "@testing-library/react";
import { useSyncExternalStore } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

// As Next does it: useSearchParams follows history.pushState and Back.
const address = vi.hoisted(() => new EventTarget());
vi.mock("next/navigation", () => ({
  useSearchParams: () => {
    const search = useSyncExternalStore(
      (changed) => {
        address.addEventListener("change", changed);
        return () => address.removeEventListener("change", changed);
      },
      () => window.location.search,
    );
    return new URLSearchParams(search);
  },
}));

import FamilyTree from "@/components/family-tree/FamilyTree";
import { PEOPLE } from "@/lib/family-tree/people";
import { ROOT_ID } from "@/lib/family-tree/tree";

const go = (url: string) => {
  window.history.replaceState(null, "", url);
  address.dispatchEvent(new Event("change"));
};
const push = window.history.pushState.bind(window.history);
window.history.pushState = (...args) => {
  push(...args);
  address.dispatchEvent(new Event("change"));
};

const tree = { people: PEOPLE, rootId: ROOT_ID };
const card = (name: RegExp) => screen.queryByRole("treeitem", { name });
const panel = () => screen.queryByRole("complementary");

describe("FamilyTree", () => {
  beforeEach(() => go("/family-tree"));

  it("opens on three generations", () => {
    render(<FamilyTree tree={tree} />);
    expect(screen.getByText("3 gens")).toBeInTheDocument();
    expect(screen.getByRole("slider")).toHaveAttribute("aria-valuetext", "3 generations");
    expect(card(/^Richard Wayne Hudson Sr/)).not.toBeNull();
    expect(card(/^Robert Winston Hudson Sr/)).toBeNull();
  });

  it("goes just deep enough for someone further back, picked or linked to", () => {
    const { unmount } = render(<FamilyTree tree={tree} />);
    fireEvent.click(screen.getByRole("button", { name: "People" }));
    fireEvent.click(screen.getByRole("button", { name: /^Robert Winston Hudson Sr/ }));
    expect(screen.getByText("4 gens")).toBeInTheDocument();
    expect(card(/^Robert Winston Hudson Sr/)).toHaveAttribute("aria-selected", "true");
    unmount();
    go("/family-tree?person=evan-luther");
    render(<FamilyTree tree={tree} />);
    expect(screen.getByText("4 gens")).toBeInTheDocument();
  });

  it("closes the panel when Depth takes the person off the chart", () => {
    go("/family-tree?person=evan-luther");
    render(<FamilyTree tree={tree} />);
    expect(panel()).toHaveAccessibleName("Evan Luther");
    fireEvent.change(screen.getByRole("slider"), { target: { value: "1" } });
    expect(panel()).toBeNull();
    expect(window.location.search).toBe("");
  });

  it("keeps the zoom when another tab is opened and closed", () => {
    render(<FamilyTree tree={tree} />);
    const place = () => screen.getByRole("tree").querySelector("g")?.getAttribute("transform");
    fireEvent.click(screen.getByRole("button", { name: "Zoom in" }));
    const before = place();
    fireEvent.click(screen.getByRole("button", { name: "Method" }));
    fireEvent.click(screen.getByRole("button", { name: "Chart" }));
    expect(place()).toBe(before);
  });

  it("keeps who is open in the address, and follows Back", () => {
    render(<FamilyTree tree={tree} />);
    fireEvent.click(card(/^Richard Wayne Hudson Sr/)!);
    expect(window.location.search).toMatch(/^\?person=/);
    expect(panel()).toHaveAccessibleName(/^Richard Wayne Hudson Sr/);
    act(() => go("/family-tree"));
    expect(panel()).toBeNull();
  });

  it("closes on Escape or a click beside the cards, and returns to the card", () => {
    render(<FamilyTree tree={tree} />);
    const richard = card(/^Richard Wayne Hudson Sr/)!;
    fireEvent.click(richard);
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(panel()).toBeNull();
    expect(richard).toHaveFocus();
    fireEvent.click(richard);
    fireEvent.click(screen.getByRole("tree"));
    expect(panel()).toBeNull();
  });

  it("is one stop for Tab, with the arrow keys moving between people", () => {
    const { container } = render(<FamilyTree tree={tree} />);
    const stops = container.querySelectorAll('[role="treeitem"][tabindex="0"]');
    expect(stops).toHaveLength(1);
    act(() => (stops[0] as SVGElement).focus());
    fireEvent.keyDown(stops[0], { key: "ArrowUp" });
    const parent = document.activeElement!;
    expect(parent).toHaveAttribute("aria-level", "1");
    expect(parent).toHaveAttribute("tabindex", "0");
    fireEvent.keyDown(parent, { key: "ArrowDown" });
    expect(document.activeElement).toHaveAttribute("aria-level", "2");
  });

  it("shows a spouse, brothers and sisters, and who they had children with", () => {
    go("/family-tree?person=alice-moak");
    render(<FamilyTree tree={tree} />);
    expect(screen.getByText("Jim Johnson")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Brothers and sisters" })).toBeInTheDocument();
    act(() => go("/family-tree?person=nora-odom"));
    expect(screen.getByRole("heading", { name: "Had children with" })).toBeInTheDocument();
  });

  it("says so when the link is to someone who isn't in the tree", () => {
    go("/family-tree?person=nobody");
    render(<FamilyTree tree={tree} />);
    expect(screen.getByRole("status")).toHaveTextContent(/isn.t in the tree/);
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("keeps a search after someone is opened from it", () => {
    render(<FamilyTree tree={tree} />);
    fireEvent.click(screen.getByRole("button", { name: "People" }));
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "moak alice" } });
    fireEvent.click(screen.getByRole("button", { name: /^Alice Moak/ }));
    fireEvent.click(screen.getByRole("button", { name: "People" }));
    expect(screen.getByRole("searchbox")).toHaveValue("moak alice");
  });
});
