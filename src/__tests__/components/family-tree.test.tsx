import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import FamilyTree from "@/components/family-tree/FamilyTree";
import { PEOPLE } from "@/lib/family-tree/people";
import { ROOT_ID } from "@/lib/family-tree/tree";

const tree = { people: PEOPLE, rootId: ROOT_ID };
const card = (name: RegExp) => screen.queryByRole("treeitem", { name });

describe("FamilyTree", () => {
  it("opens on three generations", () => {
    render(<FamilyTree tree={tree} />);
    expect(screen.getByText("3 gens")).toBeInTheDocument();
    expect(card(/^Richard Wayne Hudson Sr/)).not.toBeNull();
    expect(card(/^Robert Winston Hudson Sr/)).toBeNull();
  });

  it("goes just deep enough for someone further back, picked or linked to", () => {
    const { unmount } = render(<FamilyTree tree={tree} />);
    fireEvent.click(screen.getByRole("button", { name: "People" }));
    fireEvent.click(screen.getByRole("button", { name: /^Robert Winston Hudson Sr/ }));
    expect(screen.getByText("4 gens")).toBeInTheDocument();
    expect(card(/^Robert Winston Hudson Sr/)).not.toBeNull();
    unmount();
    render(<FamilyTree tree={tree} initialPerson="evan-luther" />);
    expect(screen.getByText("4 gens")).toBeInTheDocument();
  });

  it("closes the panel when Depth takes the person off the chart", () => {
    render(<FamilyTree tree={tree} initialPerson="evan-luther" />);
    expect(screen.getByRole("button", { name: "Close" })).toBeInTheDocument();
    fireEvent.change(screen.getByRole("slider"), { target: { value: "1" } });
    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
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
});
