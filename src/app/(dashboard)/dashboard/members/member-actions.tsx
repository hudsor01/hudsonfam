"use client";

import { useState } from "react";
import { toast } from "sonner";
import { updateUserRole, banUser, unbanUser } from "@/lib/dashboard-actions";
import { actionErrorMessage, ACTION_FALLBACK_MESSAGE } from "@/lib/action-result";
import { TEXT_LIMITS } from "@/lib/schemas";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface MemberActionsProps {
  userId: string;
  /** Name (or email) for per-row accessible names on the role select and Ban/Unban. */
  userName: string;
  currentRole: string;
  isBanned: boolean;
  isSelf: boolean;
}


// D-19: expected failures arrive as result codes mapped to UI-SPEC copy;
// thrown errors show fixed fallbacks (production redacts their messages).
export function MemberActions({ userId, userName, currentRole, isBanned, isSelf }: MemberActionsProps) {
  const [loading, setLoading] = useState(false);
  const [banReason, setBanReason] = useState("");
  // Controlled so the dialog stays open until the server answers (a Radix
  // Action closes on click otherwise) and a failure shows inside it: the modal
  // hides the toaster from screen readers while open.
  const [banOpen, setBanOpen] = useState(false);
  const [banError, setBanError] = useState<string | null>(null);

  const handleRoleChange = async (newRole: string) => {
    setLoading(true);
    try {
      const result = await updateUserRole(userId, newRole);
      if (!result.ok) {
        toast.error(actionErrorMessage(result.error, ACTION_FALLBACK_MESSAGE));
        return;
      }
      toast.success(`Role updated to ${newRole}`);
    } catch {
      toast.error(ACTION_FALLBACK_MESSAGE);
    } finally {
      setLoading(false);
    }
  };

  const handleBan = async () => {
    setLoading(true);
    setBanError(null);
    try {
      const result = await banUser(userId, banReason);
      if (!result.ok) {
        setBanError(actionErrorMessage(result.error, ACTION_FALLBACK_MESSAGE));
        return;
      }
      setBanOpen(false);
      setBanReason("");
      toast.success("User banned");
    } catch {
      setBanError(ACTION_FALLBACK_MESSAGE);
    } finally {
      setLoading(false);
    }
  };

  const handleBanOpenChange = (open: boolean) => {
    if (loading) return; // no closing mid-request
    setBanOpen(open);
    if (!open) setBanError(null);
  };

  const handleUnban = async () => {
    setLoading(true);
    try {
      const result = await unbanUser(userId);
      if (!result.ok) {
        toast.error(actionErrorMessage(result.error, ACTION_FALLBACK_MESSAGE));
        return;
      }
      toast.success("User unbanned");
    } catch {
      toast.error(ACTION_FALLBACK_MESSAGE);
    } finally {
      setLoading(false);
    }
  };

  // D-11: no controls for the owner account or the acting user's own row.
  if (currentRole === "owner" || isSelf) {
    return null;
  }

  return (
    <div className="flex items-center gap-2 shrink-0">
      <Select
        value={currentRole}
        onValueChange={handleRoleChange}
        disabled={loading}
      >
        <SelectTrigger aria-label={`Role for ${userName}`} className="w-[100px] h-7 text-xs">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="member">member</SelectItem>
          <SelectItem value="admin">admin</SelectItem>
        </SelectContent>
      </Select>

      {isBanned ? (
        <button
          aria-label={`Unban ${userName}`}
          onClick={handleUnban}
          disabled={loading}
          className="text-xs text-success hover:text-success/80 transition-colors disabled:opacity-50"
        >
          Unban
        </button>
      ) : (
        <AlertDialog open={banOpen} onOpenChange={handleBanOpenChange}>
          <AlertDialogTrigger asChild>
            <button
              aria-label={`Ban ${userName}`}
              disabled={loading}
              className="text-xs text-destructive hover:text-destructive/80 transition-colors disabled:opacity-50"
            >
              Ban
            </button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Ban this user?</AlertDialogTitle>
              <AlertDialogDescription>
                This will prevent the user from accessing the site. You can unban them later. They will be signed out immediately.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <div className="space-y-1.5">
              <Label htmlFor="ban-reason" className="text-muted-foreground">Reason (optional)</Label>
              <Input
                id="ban-reason"
                type="text"
                value={banReason}
                maxLength={TEXT_LIMITS.banReason}
                onChange={(e) => setBanReason(e.target.value)}
                placeholder="Why is this user being banned?"
              />
            </div>
            {banError && (
              <p
                role="alert"
                className="bg-destructive/10 border border-destructive/25 text-destructive rounded-md p-3 text-sm"
              >
                {banError}
              </p>
            )}
            <AlertDialogFooter>
              <AlertDialogCancel disabled={loading}>Cancel</AlertDialogCancel>
              {/* aria-disabled, not disabled: the focused button must keep focus. */}
              <AlertDialogAction
                aria-disabled={loading || undefined}
                onClick={(e) => {
                  e.preventDefault();
                  if (!loading) void handleBan();
                }}
              >
                {loading ? "Banning..." : "Ban User"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </div>
  );
}
