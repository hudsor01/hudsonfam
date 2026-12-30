// SEC-03: the only photo fields public pages and client components receive.
// Never add user ids or R2 object keys.

/** Someone in a photo. `id` is their entry in the family tree, null when they have none. */
export type PhotoPerson = { name: string; id: string | null };

/** What the owner wrote about a photo. Only what was filled in is there. */
export type PhotoStory = {
  caption?: string;
  date?: string;
  place?: string;
  people?: PhotoPerson[];
};

// alt (D-05, D-09): before review it is the AI suggestion, after review the
// reviewer's text. story is what the owner saved in Photo details. Title,
// `Photo.caption` and captionSuggestion never cross to public pages.
export type PublicPhoto = { id: string; alt: string | null; story?: PhotoStory };

export function toPublicPhoto(row: {
  id: string;
  altText: string | null;
}): PublicPhoto {
  const alt = row.altText?.trim();
  return { id: row.id, alt: alt ? alt : null };
}

export type StoryRow = {
  id: string;
  altText: string | null;
  storyCaption: string | null;
  storyDate: string | null;
  storyPlace: string | null;
  people: { personId: string | null; name: string }[];
};

/** `inTree` holds the people who still have an entry: only they get a link. */
export function toStoryPhoto(row: StoryRow, inTree: ReadonlySet<string>): PublicPhoto {
  const story: PhotoStory = {
    ...(row.storyCaption && { caption: row.storyCaption }),
    ...(row.storyDate && { date: row.storyDate }),
    ...(row.storyPlace && { place: row.storyPlace }),
    ...(row.people.length > 0 && {
      people: row.people.map(({ personId, name }) => ({
        name,
        id: personId && inTree.has(personId) ? personId : null,
      })),
    }),
  };
  return { ...toPublicPhoto(row), ...(Object.keys(story).length > 0 && { story }) };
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
