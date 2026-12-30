"use client";

import { useState } from "react";
import Image from "next/image";
import { toast } from "sonner";
import { addPhotoToCollection } from "@/lib/collection-actions";
import { actionErrorMessage, ACTION_FALLBACK_MESSAGE } from "@/lib/action-result";

type LibraryPhoto = {
  id: string;
  title: string | null;
  caption: string | null;
  altText: string | null;
};

interface PhotoLibraryPickerProps {
  collectionId: string;
  photos: LibraryPhoto[];
  /** Label used in success toast and empty-state copy. Defaults to "memorial collection". */
  label?: string;
  /** When true, all add buttons are disabled (e.g. cap reached). */
  disabled?: boolean;
}

export function PhotoLibraryPicker({
  collectionId,
  photos,
  label = "memorial collection",
  disabled = false,
}: PhotoLibraryPickerProps) {
  const [adding, setAdding] = useState<string | null>(null);
  const [added, setAdded] = useState<Set<string>>(new Set());

  async function handleAdd(photoId: string) {
    if (disabled) return;
    setAdding(photoId);
    try {
      const result = await addPhotoToCollection(collectionId, photoId);
      if (!result.ok) {
        toast.error(actionErrorMessage(result.error, ACTION_FALLBACK_MESSAGE));
        return;
      }
      setAdded((prev) => new Set(prev).add(photoId));
      toast.success(`Photo added to ${label}`);
    } catch {
      toast.error(ACTION_FALLBACK_MESSAGE);
    } finally {
      setAdding(null);
    }
  }

  const visible = photos.filter((p) => !added.has(p.id));
  // IN-B08: `||`, so an empty title falls through instead of naming "Add ".
  const nameOf = (p: LibraryPhoto) => p.title || p.caption || null;

  if (visible.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">
        All library photos are already in the {label}.
      </p>
    );
  }

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
      {visible.map((photo) => (
        <div
          key={photo.id}
          className="relative group bg-card border border-border rounded-lg overflow-hidden"
        >
          <div className="@container aspect-square">
            <Image
              src={`/api/images/${photo.id}?size=thumbnail`}
              // IN-B04: the photo's alt text first; `||` so an empty string
              // never marks the thumbnail decorative. The title (an upload
              // file name) is not an alt.
              alt={photo.altText || photo.caption || "Photo"}
              width={400}
              height={400}
              className="w-full h-full photo-crop"
              loading="lazy"
              unoptimized
            />
          </div>
          <div className="px-3 py-2">
            {nameOf(photo) && (
              <p className="text-xs text-muted-foreground truncate">{nameOf(photo)}</p>
            )}
          </div>
          <button
            disabled={disabled || adding === photo.id}
            onClick={() => handleAdd(photo.id)}
            {...(!disabled && adding !== photo.id && {
              "aria-label": `Add ${nameOf(photo) ?? "photo"}`,
            })}
            className="absolute inset-0 flex items-center justify-center bg-background/0 group-hover:bg-background/60 focus-visible:bg-background/60 focus-visible:ring-2 focus-visible:ring-ring outline-none [@media(hover:none)]:bg-background/60 transition-colors disabled:pointer-events-none"
          >
            <span className="opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100 transition-opacity inline-flex items-center gap-1.5 bg-primary text-primary-foreground px-3 py-1.5 rounded-lg text-xs font-medium shadow-sm disabled:opacity-50">
              {adding === photo.id ? "Adding..." : disabled ? "Cap reached" : "+ Add"}
            </span>
          </button>
        </div>
      ))}
    </div>
  );
}
