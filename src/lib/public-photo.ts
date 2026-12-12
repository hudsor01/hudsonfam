// SEC-03: the only photo fields public pages and client components receive.
// Never add user ids or R2 object keys.

export type PublicPhoto = { id: string };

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
