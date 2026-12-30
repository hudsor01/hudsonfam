import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

import { UnsavedChanges } from "@/app/(dashboard)/dashboard/family-tree/unsaved-changes";

const onDiscard = vi.fn();
const followed = vi.fn();
const page = (active: boolean) => (
  <div>
    <a href="/dashboard/photos" onClick={(e) => { e.preventDefault(); followed(); }}>Photos</a>
    <a href="/dashboard" data-discards-changes onClick={(e) => { e.preventDefault(); followed(); }}>Cancel</a>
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

  it("stays out of the way of Cancel, and of everything once nothing is unsaved", () => {
    const { rerender } = render(page(true));
    fireEvent.click(screen.getByText("Cancel"));
    expect(followed).toHaveBeenCalledOnce();
    rerender(page(false));
    fireEvent.click(screen.getByText("Photos"));
    expect(followed).toHaveBeenCalledTimes(2);
    expect(reloadIsStopped()).toBe(false);
  });
});
