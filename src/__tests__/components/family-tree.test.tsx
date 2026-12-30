import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useSyncExternalStore } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

// As Next does it: useSearchParams follows history.pushState and Back.
const address = vi.hoisted(() => new EventTarget());
const savePerson = vi.hoisted(() => vi.fn());
const refresh = vi.hoisted(() => vi.fn());
vi.mock("@/lib/family-tree/actions", () => ({
  savePerson,
  deletePerson: vi.fn(),
  undoChange: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh }),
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

  it("shows someone's photos in their entry, and opens the others in a photo", async () => {
    const people = [{ id: "evan-luther", name: "Evan Luther" }, { id: "richard-sr", name: "Richard Hudson Sr." }];
    const photos = { "evan-luther": [{ id: "p1", alt: "Two people on a boat", story: { people } }] };
    go("/family-tree?person=evan-luther");
    render(<FamilyTree tree={tree} photos={photos} />);
    fireEvent.click(within(panel()!).getByRole("button", { name: "Photo 1 of 1: Two people on a boat" }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("link", { name: "Richard Hudson Sr." }));
    expect(window.location.search).toBe("?person=richard-sr");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(within(panel()!).queryByRole("heading", { name: "Photos" })).toBeNull();
  });

  it("links to the In Memory page from his entry only", () => {
    go("/family-tree?person=richard-sr");
    const { unmount } = render(<FamilyTree tree={tree} />);
    expect(screen.getByRole("link", { name: "Visit his In Memory page" })).toHaveAttribute(
      "href",
      "/richard-hudson-sr",
    );
    unmount();
    go("/family-tree?person=evan-luther");
    render(<FamilyTree tree={tree} />);
    expect(screen.queryByRole("link", { name: "Visit his In Memory page" })).toBeNull();
  });

  it("goes one generation back from a card whose parents aren't drawn", () => {
    const { container } = render(<FamilyTree tree={tree} />);
    fireEvent.click(container.querySelector('[data-parents-of="richard-sr"]')!);
    expect(screen.getByText("4 gens")).toBeInTheDocument();
    expect(card(/^Robert Winston Hudson Sr/)).not.toBeNull();
    expect(container.querySelector('[data-parents-of="richard-sr"]')).toBeNull();
    expect(panel()).toBeNull();
  });

  it("does the same with the up arrow, and moves to a parent", () => {
    render(<FamilyTree tree={tree} />);
    const richard = card(/^Richard Wayne Hudson Sr.*up arrow for their parents/)!;
    act(() => richard.focus());
    fireEvent.keyDown(richard, { key: "ArrowUp" });
    expect(screen.getByText("4 gens")).toBeInTheDocument();
    expect(document.activeElement).toHaveAttribute("aria-level", "1");
    fireEvent.keyDown(document.activeElement!, { key: "ArrowDown" });
    expect(document.activeElement).toHaveAttribute("aria-level", "2");
  });

  it("drags with the main button only, and swipes sideways", () => {
    render(<FamilyTree tree={tree} />);
    const chart = screen.getByRole("tree");
    const place = () => {
      const [, x, k] = chart.querySelector("g")!.getAttribute("transform")!.match(/\((.+?),.*scale\((.+?)\)/)!;
      return { x: Number(x), k: Number(k) };
    };
    const start = place();
    const drag = (button: number) => {
      fireEvent.pointerDown(chart, { pointerId: 1, button, clientX: 0, clientY: 0 });
      fireEvent.pointerMove(chart, { pointerId: 1, clientX: 30, clientY: 0 });
      fireEvent.pointerUp(chart, { pointerId: 1, button });
    };
    drag(2);
    expect(place()).toEqual(start);
    drag(0);
    expect(place()).toEqual({ x: start.x + 30, k: start.k });
    fireEvent.wheel(chart, { deltaX: 40, deltaY: 5 });
    expect(place()).toEqual({ x: start.x - 10, k: start.k });
  });

  it("names whoever is open in the page title", () => {
    go("/family-tree?person=alice-moak");
    render(<FamilyTree tree={tree} />);
    expect(document.title).toBe("Alice Moak | Hudson Family Tree | The Hudson Family");
    act(() => go("/family-tree"));
    expect(document.title).toBe("Hudson Family Tree | The Hudson Family");
  });

  it("copies a link to whoever is open", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { ...window.navigator, clipboard: { writeText } });
    go("/family-tree?person=alice-moak");
    render(<FamilyTree tree={tree} />);
    fireEvent.click(screen.getByRole("button", { name: "Copy a link to Alice Moak" }));
    expect(await screen.findByText("Link copied")).toBeInTheDocument();
    expect(writeText.mock.calls[0][0]).toMatch(/\?person=alice-moak$/);
    vi.unstubAllGlobals();
  });

  it("finds a spouse, and lists people A to Z under both of their surnames", () => {
    render(<FamilyTree tree={tree} />);
    fireEvent.click(screen.getByRole("button", { name: "People" }));
    const families = screen.getAllByRole("heading", { level: 2 }).map((h) => h.firstChild!.textContent!);
    expect(families).toEqual([...families].sort((a, b) => a.localeCompare(b)));
    expect(screen.getAllByRole("button", { name: /^John Leroy Hudson/ })).toHaveLength(2);
    expect(screen.getByText("born John Gracie Wynne")).toBeInTheDocument();
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "jim johnson" } });
    expect(screen.getByRole("button", { name: /^Alice Moak.*married Jim Johnson/ })).toBeInTheDocument();
    expect(screen.getByText(/^1 person matching/)).toBeInTheDocument();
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

describe("FamilyTree, for the owner", () => {
  const editor = { versions: { "evan-luther": "v1" }, changes: [] };
  const open = async () => {
    go("/family-tree?person=evan-luther");
    const view = render(<FamilyTree tree={tree} editor={editor} />);
    // The editor is fetched separately, so it is there a moment later.
    fireEvent.click(await screen.findByRole("button", { name: "Edit Evan Luther" }));
    return { ...view, name: await screen.findByLabelText("Name") };
  };

  beforeEach(() => vi.clearAllMocks());

  it("shows nobody else a way to edit", () => {
    go("/family-tree?person=evan-luther");
    render(<FamilyTree tree={tree} />);
    expect(panel()).toHaveAccessibleName("Evan Luther");
    expect(screen.queryByRole("button", { name: /^(Edit|Add|Delete|Recent changes)/ })).toBeNull();
  });

  it("edits in the panel, and goes back to the person once saved", async () => {
    savePerson.mockResolvedValue({ ok: true, changed: true, id: "evan-luther" });
    await open();
    expect(panel()).toHaveAccessibleName("Edit Evan Luther");
    expect(screen.getByRole("tree")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Nickname"), { target: { value: "Ev" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(panel()).toHaveAccessibleName("Evan Luther"));
    expect(savePerson.mock.calls[0][0]).toMatchObject({ id: "evan-luther", version: "v1", parentOf: null });
  });

  it("asks before another card, Escape or Method throws away what was typed", async () => {
    const { name } = await open();
    fireEvent.change(name, { target: { value: "Someone" } });
    for (const leave of [
      () => fireEvent.click(card(/^Richard Wayne Hudson Sr/)!),
      () => fireEvent.keyDown(document.body, { key: "Escape" }),
      () => fireEvent.click(screen.getByText("Method")),
    ]) {
      leave();
      fireEvent.click(await screen.findByRole("button", { name: "Keep editing" }));
      await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
      expect(panel()).toHaveAccessibleName("Edit Evan Luther");
    }
    fireEvent.click(card(/^Richard Wayne Hudson Sr/)!);
    fireEvent.click(await screen.findByRole("button", { name: "Discard changes" }));
    await waitFor(() => expect(panel()).toHaveAccessibleName(/^Richard Wayne Hudson Sr/));
  });

  it("keeps the keyboard where it was after a warning or Recent changes is closed", async () => {
    await open();
    const nickname = screen.getByLabelText("Nickname");
    nickname.focus();
    fireEvent.change(nickname, { target: { value: "Ev" } });
    fireEvent.keyDown(document.body, { key: "Escape" });
    fireEvent.click(await screen.findByRole("button", { name: "Keep editing" }));
    await waitFor(() => expect(nickname).toHaveFocus());

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    const button = screen.getByRole("button", { name: "Recent changes" });
    button.focus();
    fireEvent.click(button);
    const list = await screen.findByRole("dialog", { name: "Recent changes" });
    fireEvent.click(within(list).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(button).toHaveFocus());
  });

  it("keeps what was typed when they were changed elsewhere, until the latest is asked for", async () => {
    savePerson.mockResolvedValue({ ok: false, message: "Changed somewhere else.", stale: true });
    await open();
    const nickname = screen.getByLabelText("Nickname");
    fireEvent.change(nickname, { target: { value: "Ev" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    const latest = await screen.findByRole("button", { name: "Load the latest" });
    expect(nickname).toHaveValue("Ev");
    expect(refresh).not.toHaveBeenCalled();
    fireEvent.click(latest);
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("keeps the form open, with a way to sign in, when the sign-in has run out", async () => {
    savePerson.mockResolvedValue({ ok: false, message: "No longer signed in.", signedOut: true });
    await open();
    const nickname = screen.getByLabelText("Nickname");
    fireEvent.change(nickname, { target: { value: "Ev" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByRole("link", { name: "Sign in" })).toHaveAttribute("target", "_blank");
    expect(nickname).toHaveValue("Ev");
  });

  it("fills in the other parent when there has only been one", async () => {
    go("/family-tree?person=robert-winston");
    render(<FamilyTree tree={tree} editor={editor} />);
    fireEvent.click(await screen.findByRole("button", { name: "Add child" }));
    expect(await screen.findByRole("button", { name: /^Other parent Nora/ })).toBeInTheDocument();
  });

  it("says who is chosen as a parent along with the label", async () => {
    await open();
    expect(screen.getByRole("button", { name: "Parent Christopher Luther" })).toBeInTheDocument();
  });

  it("adds a child under the person who is open, then opens the child", async () => {
    savePerson.mockResolvedValue({ ok: true, changed: true, id: "new-child" });
    go("/family-tree?person=evan-luther");
    const { rerender } = render(<FamilyTree tree={tree} editor={editor} />);
    fireEvent.click(await screen.findByRole("button", { name: "Add child" }));
    fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "New Child" } });
    fireEvent.click(screen.getByRole("button", { name: "Add to tree" }));
    await waitFor(() => expect(window.location.search).toBe("?person=new-child"));
    expect(savePerson.mock.calls[0][0]).toMatchObject({ id: null, values: { parentA: "evan-luther" } });
    expect(screen.queryByRole("status")).toBeNull();
    const child = { id: "new-child", name: "New Child", sex: "?", father: "evan-luther" } as const;
    rerender(
      <FamilyTree tree={{ ...tree, people: { ...PEOPLE, [child.id]: child } }} editor={editor} />,
    );
    expect(panel()).toHaveAccessibleName("New Child");
    expect(card(/^New Child/)).not.toBeNull();
  });
});
