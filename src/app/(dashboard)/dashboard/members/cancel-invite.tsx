"use client";

import { useState } from "react";
import { toast } from "sonner";
import { cancelInvite } from "@/lib/dashboard-actions";
import { actionErrorMessage, ACTION_FALLBACK_MESSAGE } from "@/lib/action-result";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

interface CancelInviteProps {
  inviteId: string;
  email: string;
}

export function CancelInvite({ inviteId, email }: CancelInviteProps) {
  // Controlled, like the Ban dialog: it stays open until the server answers,
  // and a refusal shows inside it.
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleCancel() {
    setLoading(true);
    setError(null);
    try {
      const result = await cancelInvite(inviteId);
      if (!result.ok) {
        setError(actionErrorMessage(result.error, ACTION_FALLBACK_MESSAGE));
        return;
      }
      setOpen(false);
      toast.success("Invite canceled");
    } catch {
      setError(ACTION_FALLBACK_MESSAGE);
    } finally {
      setLoading(false);
    }
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (loading) return; // no closing mid-request
        setOpen(next);
        if (!next) setError(null);
      }}
    >
      <AlertDialogTrigger asChild>
        <button
          type="button"
          aria-label={`Cancel invite for ${email}`}
          className="shrink-0 text-xs text-destructive hover:text-destructive/80 transition-colors"
        >
          Cancel
        </button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Cancel this invite?</AlertDialogTitle>
          <AlertDialogDescription>
            The invite link for {email} will stop working. You can send a new invite later.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error && (
          <p
            role="alert"
            className="bg-destructive/10 border border-destructive/25 text-destructive rounded-md p-3 text-sm"
          >
            {error}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={loading}>Keep invite</AlertDialogCancel>
          {/* aria-disabled, not disabled: the focused button must keep focus. */}
          <AlertDialogAction
            aria-disabled={loading || undefined}
            onClick={(e) => {
              e.preventDefault();
              if (!loading) void handleCancel();
            }}
          >
            {loading ? "Canceling..." : "Cancel invite"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
