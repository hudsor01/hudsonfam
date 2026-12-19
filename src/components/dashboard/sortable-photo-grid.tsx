"use client";

import { useState } from "react";
import Image from "next/image";
import { GripVertical, X } from "lucide-react";
import { toast } from "sonner";
import {
  Sortable,
  SortableContent,
  SortableItem,
  SortableItemHandle,
  SortableOverlay,
} from "@/components/ui/sortable";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  reorderCollectionPhoto,
  setPhotoLayout,
  removePhotoFromCollection,
} from "@/lib/collection-actions";
import { actionErrorMessage, ACTION_FALLBACK_MESSAGE } from "@/lib/action-result";
import { photoLabel } from "@/lib/utils";

type PhotoItem = {
  photoId: string;
  caption: string | null;
  /** The photo's reviewed or suggested alt text (IN-B04). */
  altText: string | null;
  layout: string;
};

// IN-B04: alt text first, then the caption; `||` so an empty string never
// marks a thumbnail decorative.
function thumbAlt(item: Pick<PhotoItem, "altText" | "caption"> | undefined): string {
  return item?.altText || item?.caption || "Photo";
}

interface SortablePhotoGridProps {
  collectionId: string;
  items: PhotoItem[];
  /** When true, renders thumbnails only: no drag handles, remove buttons or layout selects. */
  readOnly?: boolean;
}

const LAYOUT_OPTIONS = ["auto", "wide", "tall", "feature"] as const;

export function SortablePhotoGrid({
  collectionId,
  items: initialItems,
  readOnly = false,
}: SortablePhotoGridProps) {
  const [items, setItems] = useState<PhotoItem[]>(initialItems);

  // DATA-01 / UI-SPEC Surface 4: after router.refresh() the server order wins.
  // Sync from props during render ("store previous props") instead of a key
  // remount, so keyboard focus on a drag handle and an open layout Select
  // survive. A new array with the same content keeps any optimistic order.
  const serverKey = initialItems
    .map((i) => `${i.photoId}:${i.layout}:${i.caption ?? ""}:${i.altText ?? ""}`)
    .join("|");
  const [prevKey, setPrevKey] = useState(serverKey);
  if (serverKey !== prevKey) {
    setPrevKey(serverKey);
    setItems(initialItems);
  }

  async function handleReorder(newItems: PhotoItem[]) {
    const prev = items;
    setItems(newItems);
    try {
      const result = await reorderCollectionPhoto(
        collectionId,
        newItems.map((i) => i.photoId),
      );
      if (!result.ok) {
        setItems(prev);
        toast.error(actionErrorMessage(result.error, ACTION_FALLBACK_MESSAGE));
        return;
      }
      toast.success("Order saved");
    } catch {
      setItems(prev);
      toast.error(ACTION_FALLBACK_MESSAGE);
    }
  }

  async function handleLayoutChange(photoId: string, layout: string) {
    const prev = items;
    setItems((cur) =>
      cur.map((i) => (i.photoId === photoId ? { ...i, layout } : i)),
    );
    try {
      const result = await setPhotoLayout(collectionId, photoId, layout);
      if (!result.ok) {
        setItems(prev);
        toast.error(actionErrorMessage(result.error, ACTION_FALLBACK_MESSAGE));
      }
    } catch {
      setItems(prev);
      toast.error(ACTION_FALLBACK_MESSAGE);
    }
  }

  async function handleRemove(photoId: string) {
    const prev = items;
    setItems((cur) => cur.filter((i) => i.photoId !== photoId));
    try {
      const result = await removePhotoFromCollection(collectionId, photoId);
      if (!result.ok) {
        setItems(prev);
        toast.error(actionErrorMessage(result.error, ACTION_FALLBACK_MESSAGE));
        return;
      }
      toast.success("Photo removed");
    } catch {
      setItems(prev);
      toast.error(ACTION_FALLBACK_MESSAGE);
    }
  }

  if (items.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">
        No photos in this collection yet
      </p>
    );
  }

  if (readOnly) {
    return (
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
        {items.map((item) => (
          <div
            key={item.photoId}
            className="flex flex-col overflow-hidden rounded-lg border border-border bg-card"
          >
            <div className="aspect-square w-full overflow-hidden">
              <Image
                src={`/api/images/${item.photoId}?size=thumbnail`}
                alt={thumbAlt(item)}
                width={400}
                height={400}
                className="h-full w-full object-cover"
                unoptimized
              />
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <Sortable
      value={items}
      onValueChange={handleReorder}
      getItemValue={(item) => item.photoId}
      orientation="mixed"
    >
      <SortableContent className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
        {items.map((item, index) => {
          // IN-B05: each control names its photo, so the list is not N
          // identical "Remove photo" buttons.
          const label = photoLabel([item.altText, item.caption], index + 1);
          return (
            <SortableItem
              key={item.photoId}
              value={item.photoId}
              className="group relative flex flex-col overflow-hidden rounded-lg border border-border bg-card"
            >
              {/* Drag handle */}
              <SortableItemHandle className="absolute left-1 top-1 z-10 flex size-6 items-center justify-center rounded bg-background/70 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100">
                <GripVertical className="size-3.5 text-muted-foreground" />
                <span className="sr-only">{`Drag ${label} to reorder`}</span>
              </SortableItemHandle>

              {/* Remove button */}
              <Button
                variant="ghost"
                size="icon"
                className="absolute right-1 top-1 z-10 size-6 rounded bg-background/70 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
                onClick={() => handleRemove(item.photoId)}
                aria-label={`Remove ${label}`}
              >
                <X className="size-3.5" />
              </Button>

              {/* Photo thumbnail */}
              <div className="aspect-square w-full overflow-hidden">
                <Image
                  src={`/api/images/${item.photoId}?size=thumbnail`}
                  alt={thumbAlt(item)}
                  width={400}
                  height={400}
                  className="h-full w-full object-cover"
                  draggable={false}
                  unoptimized
                />
              </div>

              {/* Layout selector */}
              <div className="p-1.5">
                <Select
                  value={item.layout}
                  onValueChange={(v) => handleLayoutChange(item.photoId, v)}
                >
                  <SelectTrigger className="h-7 w-full text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {LAYOUT_OPTIONS.map((opt) => (
                      <SelectItem key={opt} value={opt} className="text-xs">
                        {opt.charAt(0).toUpperCase() + opt.slice(1)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </SortableItem>
          );
        })}
      </SortableContent>

      <SortableOverlay>
        {({ value }) => {
          const item = items.find((i) => i.photoId === value);
          return (
            <div className="flex flex-col overflow-hidden rounded-lg border border-border bg-card shadow-lg">
              <div className="aspect-square w-full overflow-hidden">
                <Image
                  src={`/api/images/${String(value)}?size=thumbnail`}
                  alt={thumbAlt(item)}
                  width={400}
                  height={400}
                  className="h-full w-full object-cover"
                  draggable={false}
                  unoptimized
                />
              </div>
            </div>
          );
        }}
      </SortableOverlay>
    </Sortable>
  );
}
