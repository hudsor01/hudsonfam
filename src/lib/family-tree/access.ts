import "server-only";
import { redirect } from "next/navigation";
import type { Session } from "@/lib/auth";
import { isOwnerEmail } from "@/lib/auth-hooks";
import { requireRole } from "@/lib/session";

/**
 * One person edits the tree: the owner account whose verified address is
 * OWNER_EMAIL. The role alone is not enough, and with OWNER_EMAIL unset nobody
 * can. The address stays out of the code because the repository is public.
 */
export function isFamilyTreeEditor(session: Session): boolean {
  const { role, email, emailVerified } = session.user;
  return role === "owner" && emailVerified && isOwnerEmail(email);
}

export async function requireFamilyTreeEditor(): Promise<Session> {
  const session = await requireRole(["owner"]);
  if (!isFamilyTreeEditor(session)) redirect("/");
  return session;
}
