import "server-only";
import type { Session } from "@/lib/auth";
import { isOwnerEmail } from "@/lib/auth-hooks";
import { getActiveSession } from "@/lib/session";

/**
 * One person edits the tree: the owner account whose verified address is
 * OWNER_EMAIL. The role alone is not enough, and with OWNER_EMAIL unset nobody
 * can. The address stays out of the code because the repository is public.
 */
export function isFamilyTreeEditor(session: Session): boolean {
  const { role, email, emailVerified } = session.user;
  return role === "owner" && emailVerified && isOwnerEmail(email);
}

/**
 * For every action that changes the tree. An answer rather than a redirect:
 * leaving the page would lose what was typed when the sign-in ran out.
 */
export async function canEditFamilyTree(): Promise<boolean> {
  const session = await getActiveSession();
  return session !== null && isFamilyTreeEditor(session);
}
