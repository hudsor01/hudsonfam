// DATA-01: collection positions. Pure helpers shared by the collection actions
// and the upload route; callers run them inside a transaction that has locked
// the Collection row, so the inputs cannot change underneath them.

/**
 * The position for a new member: one past the highest existing `sortOrder`
 * over ALL members, trashed ones included, so a removal or a later restore can
 * never produce a duplicate position. `max` is `_max.sortOrder` from an
 * aggregate, which is null for an empty collection.
 */
export function nextSortOrder(max: number | null | undefined): number {
  return (max ?? -1) + 1;
}

/**
 * Slot-preserving reorder (RESEARCH Pitfall 5). `current` is every member
 * photoId in its present order (sortOrder asc, id asc, trashed included);
 * `supplied` is the new order of the members the user can see. The indexes of
 * `current` held by supplied ids, in ascending order, receive the supplied ids
 * in supplied order; every other index keeps its id, so trashed members keep
 * their position for a restore.
 *
 * Throws on a supplied id that is not in `current` or on duplicates; callers
 * validate first.
 */
export function mergeOrder(current: string[], supplied: string[]): string[] {
  const wanted = new Set(supplied);
  if (wanted.size !== supplied.length) {
    throw new Error("mergeOrder: duplicate supplied id");
  }
  const present = new Set(current);
  for (const id of supplied) {
    if (!present.has(id)) throw new Error("mergeOrder: supplied id is not a member");
  }

  const result = [...current];
  let next = 0;
  current.forEach((id, index) => {
    if (wanted.has(id)) result[index] = supplied[next++];
  });
  return result;
}
