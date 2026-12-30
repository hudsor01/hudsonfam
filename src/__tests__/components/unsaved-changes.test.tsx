import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

import { UnsavedChanges } from "@/components/family-tree/editor/unsaved-changes";

const onDiscard = vi.fn();
const followed = vi.fn();
const page = (active: boolean) => (
  <div>
    <a href="/dashboard/photos" onClick={(e) => { e.preventDefault(); followed(); }}>Photos</a>
    <UnsavedChanges active={active} onDiscard={onDiscard} />
  </div>
);
const reloadIsStopped = () => {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
};

describe("UnsavedChanges", () => {
  beforeEach(() => vi.clearAllMocks());

  it("asks before a link or a reload, and leaves only when told to", () => {
    render(page(true));
    expect(reloadIsStopped()).toBe(true);
    fireEvent.click(screen.getByText("Photos"));
    expect(followed).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Keep editing"));
    expect(push).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Photos"));
    fireEvent.click(screen.getByText("Discard changes"));
    expect(onDiscard).toHaveBeenCalledOnce();
    expect(push).toHaveBeenCalledWith("/dashboard/photos");
  });

  it("stays out of the way once nothing is unsaved", () => {
    const { rerender } = render(page(true));
    rerender(page(false));
    fireEvent.click(screen.getByText("Photos"));
    expect(followed).toHaveBeenCalledOnce();
    expect(reloadIsStopped()).toBe(false);
  });
});
