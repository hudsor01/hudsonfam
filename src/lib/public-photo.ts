// SEC-03: the only photo fields public pages and client components receive.
// Never add user ids or R2 object keys.

// alt is the one public field beyond the id (D-05, D-09): before review it is
// the AI suggestion, after review the reviewer's text. Title, caption and
// captionSuggestion never cross to public pages.
export type PublicPhoto = { id: string; alt: string | null };

export function toPublicPhoto(row: {
  id: string;
  altText: string | null;
}): PublicPhoto {
  const alt = row.altText?.trim();
  return { id: row.id, alt: alt ? alt : null };
}

export type PublicAlbumCard = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  date: Date | null;
  coverPhotoId: string | null;
  photoCount: number;
};

export type PublicMemorialPhoto = { id: string; caption: string | null };
