"use client";

import { useState } from "react";
import { toast } from "sonner";
import { updateUserRole, banUser, unbanUser } from "@/lib/dashboard-actions";
import { actionErrorMessage } from "@/lib/action-result";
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

interface MemberActionsProps {
  userId: string;
  currentRole: string;
  isBanned: boolean;
  isSelf: boolean;
}

const ROLE_FALLBACK = "Failed to update role";
const BAN_FALLBACK = "Failed to ban user";
const UNBAN_FALLBACK = "Failed to unban user";

// D-19: expected failures arrive as result codes mapped to UI-SPEC copy;
// thrown errors show fixed fallbacks (production redacts their messages).
export function MemberActions({ userId, currentRole, isBanned, isSelf }: MemberActionsProps) {
  const [loading, setLoading] = useState(false);
  const [banReason, setBanReason] = useState("");

  const handleRoleChange = async (newRole: string) => {
    setLoading(true);
    try {
      const result = await updateUserRole(userId, newRole);
      if (!result.ok) {
        toast.error(actionErrorMessage(result.error, ROLE_FALLBACK));
        return;
      }
      toast.success(`Role updated to ${newRole}`);
    } catch {
      toast.error(ROLE_FALLBACK);
    } finally {
      setLoading(false);
    }
  };

  const handleBan = async () => {
    setLoading(true);
    try {
      const result = await banUser(userId, banReason);
      if (!result.ok) {
        toast.error(actionErrorMessage(result.error, BAN_FALLBACK));
        return;
      }
      toast.success("User banned");
      setBanReason("");
    } catch {
      toast.error(BAN_FALLBACK);
    } finally {
      setLoading(false);
    }
  };

  const handleUnban = async () => {
    setLoading(true);
    try {
      const result = await unbanUser(userId);
      if (!result.ok) {
        toast.error(actionErrorMessage(result.error, UNBAN_FALLBACK));
        return;
      }
      toast.success("User unbanned");
    } catch {
      toast.error(UNBAN_FALLBACK);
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
        <SelectTrigger className="w-[100px] h-7 text-xs">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="member">member</SelectItem>
          <SelectItem value="admin">admin</SelectItem>
        </SelectContent>
      </Select>

      {isBanned ? (
        <button
          onClick={handleUnban}
          disabled={loading}
          className="text-xs text-success hover:text-success/80 transition-colors disabled:opacity-50"
        >
          Unban
        </button>
      ) : (
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <button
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
              <label className="text-sm font-medium text-muted-foreground">Reason (optional)</label>
              <input
                type="text"
                value={banReason}
                onChange={(e) => setBanReason(e.target.value)}
                placeholder="Why is this user being banned?"
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-text-dim focus:outline-none focus:border-primary"
              />
            </div>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={handleBan} disabled={loading}>
                {loading ? "Banning..." : "Ban User"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </div>
  );
}
