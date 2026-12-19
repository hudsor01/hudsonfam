"use client";

import { useState } from "react";
import { toast } from "sonner";
import { updateUserRole, banUser, unbanUser } from "@/lib/dashboard-actions";
import { actionErrorMessage, ACTION_FALLBACK_MESSAGE } from "@/lib/action-result";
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
    try {
      const result = await banUser(userId, banReason);
      if (!result.ok) {
        toast.error(actionErrorMessage(result.error, ACTION_FALLBACK_MESSAGE));
        return;
      }
      toast.success("User banned");
      setBanReason("");
    } catch {
      toast.error(ACTION_FALLBACK_MESSAGE);
    } finally {
      setLoading(false);
    }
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
        <AlertDialog>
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
                onChange={(e) => setBanReason(e.target.value)}
                placeholder="Why is this user being banned?"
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
