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
import { actionErrorMessage, type ActionResult } from "@/lib/action-result";
import type { Role } from "@/lib/permissions";
import { buildPhotoMenu, type MenuCollection } from "./photo-menu";

const COLLECTION_FALLBACK = "Failed to update collection";
const DELETE_FALLBACK = "Failed to delete";

interface PhotoActionsProps {
  photoId: string;
  role: Role;
  isPhotoOwner: boolean;
  collections: MenuCollection[];
  memberCollectionIds: string[];
  /** Passed only when the viewer may delete (owner/admin); omitted hides Delete. */
  deleteAction?: () => Promise<ActionResult>;
}

export function PhotoActions({
  photoId,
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
  // in production, so failures always show fixed copy.
  async function handleDelete() {
    if (!deleteAction) return;
    setLoading(true);
    try {
      const result = await deleteAction();
      if (!result.ok) {
        toast.error(actionErrorMessage(result.error, DELETE_FALLBACK));
        return;
      }
      toast.success("Photo deleted");
    } catch {
      toast.error(DELETE_FALLBACK);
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
        toast.error(actionErrorMessage(result.error, COLLECTION_FALLBACK));
        return;
      }
      toast.success(isMember ? "Removed from collection" : "Added to collection");
    } catch {
      toast.error(COLLECTION_FALLBACK);
    }
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="p-1.5 rounded-md bg-background/80 text-text-dim hover:text-foreground hover:bg-background transition-colors"
            aria-label="Photo actions"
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
                Delete
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      {menu.showDelete && (
        <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete photo?</AlertDialogTitle>
              <AlertDialogDescription>
                This will permanently delete this photo. This action cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={handleDelete} disabled={loading}>
                {loading ? "Deleting..." : "Delete"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </>
  );
}
