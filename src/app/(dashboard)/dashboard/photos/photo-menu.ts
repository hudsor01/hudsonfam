// Phase 41 (D-06, D-07, D-09): pure photo dropdown model shared by PhotoActions
// and its tests. The photos page already filters collections server-side with
// canMutateCollection; this is a defensive mirror so the UI never offers a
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
  collections: MenuCollection[];
  canDelete: boolean;
}): PhotoMenu {
  const { role, collections, canDelete } = input;

  // Surfaces (Memorial, Featured) are owner-only.
  const surfaceItems =
    role === "owner" ? collections.filter((c) => c.kind === "surface") : [];
  // Members change no albums: those are public at once (INVITE-01).
  const albumItems =
    role === "member" ? [] : collections.filter((c) => c.kind !== "surface");

  return {
    surfaceItems,
    albumItems,
    showCollections: surfaceItems.length + albumItems.length > 0,
    showSeparatorBetweenGroups: surfaceItems.length > 0 && albumItems.length > 0,
    showDelete: canDelete && (role === "owner" || role === "admin"),
  };
}
