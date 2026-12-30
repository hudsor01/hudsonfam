"use client";

import { useState } from "react";
import { toast } from "sonner";
import { MoreHorizontal, ExternalLink, Trash2, FolderPlus } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuCheckboxItem,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  addPhotoToCollection,
  removePhotoFromCollection,
} from "@/lib/collection-actions";
import { actionErrorMessage, ACTION_FALLBACK_MESSAGE, type ActionResult } from "@/lib/action-result";
import type { Role } from "@/lib/permissions";
import { buildPhotoMenu, type MenuCollection } from "./photo-menu";


interface PhotoActionsProps {
  photoId: string;
  photoName: string;
  role: Role;
  isPhotoOwner: boolean;
  collections: MenuCollection[];
  memberCollectionIds: string[];
  /** Passed only when the viewer may delete (owner/admin); omitted hides Move to Trash. */
  deleteAction?: () => Promise<ActionResult>;
}

export function PhotoActions({
  photoId,
  photoName,
  role,
  isPhotoOwner,
  collections,
  memberCollectionIds,
  deleteAction,
}: PhotoActionsProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  const menu = buildPhotoMenu({
    role,
    isPhotoOwner,
    collections,
    canDelete: Boolean(deleteAction),
  });

  // D-19: read the returned result; thrown server-action messages are redacted
  // in production, so failures always show fixed copy. DATA-06: this is a soft
  // delete (Move to Trash); the owner can restore it for 30 days.
  async function handleDelete() {
    if (!deleteAction) return;
    setLoading(true);
    try {
      const result = await deleteAction();
      if (!result.ok) {
        toast.error(actionErrorMessage(result.error, ACTION_FALLBACK_MESSAGE));
        return;
      }
      toast.success("Photo moved to Trash");
    } catch {
      toast.error(ACTION_FALLBACK_MESSAGE);
    } finally {
      setLoading(false);
      setConfirmOpen(false);
    }
  }

  async function handleCollectionToggle(collectionId: string, isMember: boolean) {
    try {
      const result = isMember
        ? await removePhotoFromCollection(collectionId, photoId)
        : await addPhotoToCollection(collectionId, photoId);
      if (!result.ok) {
        toast.error(actionErrorMessage(result.error, ACTION_FALLBACK_MESSAGE));
        return;
      }
      toast.success(isMember ? "Removed from collection" : "Added to collection");
    } catch {
      toast.error(ACTION_FALLBACK_MESSAGE);
    }
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            id={`photo-actions-${photoId}`}
            className="p-1.5 rounded-md bg-background/80 text-muted-foreground hover:text-foreground hover:bg-background transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label={`Actions for ${photoName}`}
          >
            <MoreHorizontal className="size-4" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={() => window.open(`/api/images/${photoId}?size=original`, "_blank")}>
            <ExternalLink className="size-4" />
            View Full Size
          </DropdownMenuItem>
          {menu.showCollections && (
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>
                <FolderPlus className="size-4" />
                Add to collection
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent>
                {/* Surface collections (owner only) first, then albums */}
                {menu.surfaceItems.map((c) => (
                  <DropdownMenuCheckboxItem
                    key={c.id}
                    checked={memberCollectionIds.includes(c.id)}
                    onCheckedChange={() =>
                      handleCollectionToggle(c.id, memberCollectionIds.includes(c.id))
                    }
                  >
                    {c.title}
                  </DropdownMenuCheckboxItem>
                ))}
                {menu.showSeparatorBetweenGroups && <DropdownMenuSeparator />}
                {menu.albumItems.map((c) => (
                  <DropdownMenuCheckboxItem
                    key={c.id}
                    checked={memberCollectionIds.includes(c.id)}
                    onCheckedChange={() =>
                      handleCollectionToggle(c.id, memberCollectionIds.includes(c.id))
                    }
                  >
                    {c.title}
                  </DropdownMenuCheckboxItem>
                ))}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          )}
          {menu.showDelete && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant="destructive"
                onClick={() => setConfirmOpen(true)}
              >
                <Trash2 className="size-4" />
                Move to Trash
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      {menu.showDelete && (
        <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Move this photo to Trash?</AlertDialogTitle>
              <AlertDialogDescription>
                {role === "owner"
                  ? "It disappears from the site and every album right away. You can restore it from Trash for 30 days, then it's deleted for good."
                  : "It disappears from the site and every album right away. The site owner can restore it from Trash for 30 days, then it's deleted for good."}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              {/* Keep the dialog open while the action runs so the pending label
                  is visible; handleDelete closes it once the action settles. */}
              <AlertDialogAction
                onClick={(e) => {
                  e.preventDefault();
                  void handleDelete();
                }}
                disabled={loading}
              >
                {loading ? "Moving..." : "Move to Trash"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </>
  );
}
