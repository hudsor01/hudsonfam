import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const cancelInvite = vi.hoisted(() => vi.fn());
vi.mock("@/lib/dashboard-actions", () => ({ cancelInvite }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import { CancelInvite } from "@/app/(dashboard)/dashboard/members/cancel-invite";
import { ACTION_ERROR_COPY, ACTION_FALLBACK_MESSAGE } from "@/lib/action-result";

beforeEach(() => vi.clearAllMocks());

async function confirm() {
  render(<CancelInvite inviteId="invite-1" email="kid@example.com" />);
  fireEvent.click(screen.getByRole("button", { name: "Cancel invite for kid@example.com" }));
  expect(cancelInvite).not.toHaveBeenCalled();
  fireEvent.click(await screen.findByRole("button", { name: "Cancel invite" }));
}

describe("CancelInvite", () => {
  it("asks first, then cancels", async () => {
    cancelInvite.mockResolvedValue({ ok: true });
    await confirm();
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Invite canceled"));
    expect(cancelInvite).toHaveBeenCalledWith("invite-1");
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("does nothing when the owner keeps the invite", async () => {
    render(<CancelInvite inviteId="invite-1" email="kid@example.com" />);
    fireEvent.click(screen.getByRole("button", { name: "Cancel invite for kid@example.com" }));
    fireEvent.click(await screen.findByRole("button", { name: "Keep invite" }));
    expect(cancelInvite).not.toHaveBeenCalled();
  });

  it("keeps the dialog open and explains a refusal", async () => {
    cancelInvite.mockResolvedValue({ ok: false, error: "INVITE_IN_USE" });
    await confirm();
    expect(await screen.findByRole("alert")).toHaveTextContent(ACTION_ERROR_COPY.INVITE_IN_USE!);
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("shows the general message when the request fails", async () => {
    cancelInvite.mockRejectedValue(new Error("network"));
    await confirm();
    expect(await screen.findByRole("alert")).toHaveTextContent(ACTION_FALLBACK_MESSAGE);
  });
});
