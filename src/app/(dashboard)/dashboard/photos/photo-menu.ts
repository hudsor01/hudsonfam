// Phase 41 (D-06, D-07, D-09): pure photo dropdown model shared by PhotoActions
// and its tests. The photos page already filters collections server-side with
// canAddPhotoToCollection; this is a defensive mirror so the UI never offers a
// control the server would refuse. Server actions remain the enforcement point.

import type { Role } from "@/lib/permissions";

export type MenuCollection = { id: string; title: string; kind: string };

export type PhotoMenu = {
  surfaceItems: MenuCollection[];
  albumItems: MenuCollection[];
  showCollections: boolean;
  showSeparatorBetweenGroups: boolean;
  showDelete: boolean;
};

export function buildPhotoMenu(input: {
  role: Role;
  isPhotoOwner: boolean;
  collections: MenuCollection[];
  canDelete: boolean;
}): PhotoMenu {
  const { role, isPhotoOwner, collections, canDelete } = input;

  // Surfaces (Memorial, Featured) are owner-only.
  const surfaceItems =
    role === "owner" ? collections.filter((c) => c.kind === "surface") : [];
  // Members may only file their own photos.
  const albumItems =
    role === "member" && !isPhotoOwner
      ? []
      : collections.filter((c) => c.kind !== "surface");

  return {
    surfaceItems,
    albumItems,
    showCollections: surfaceItems.length + albumItems.length > 0,
    showSeparatorBetweenGroups: surfaceItems.length > 0 && albumItems.length > 0,
    showDelete: canDelete && (role === "owner" || role === "admin"),
  };
}
