// Shared photo-list bounds (44 IN-06, 50 IN-06). No directive and no imports:
// a leaf module, so schemas.ts and action-result.ts can both import it without
// a cycle, and client components can import it too.

/** Most photo ids one reorder accepts (the visible members of one collection). */
export const PHOTO_ID_LIST_MAX = 2000;
