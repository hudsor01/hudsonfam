import "server-only";
import { auth, Session } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

export async function getSession(): Promise<Session | null> {
  const session = await auth.api.getSession({
    headers: await headers(),
  });
  return session;
}

export function isBannedSession(session: Session): boolean {
  return (session.user as { banned?: boolean | null }).banned === true;
}

/**
 * D-14/D-15: defense in depth for any residual session of a banned user
 * (e.g. a session that predates the ban-deletes-sessions change, or one
 * created while the ban transaction was committing). Deleting the rows is
 * enough because cookieCache is off (41-01): the next request finds no session.
 */
export async function revokeBannedSessions(session: Session): Promise<void> {
  await prisma.session.deleteMany({ where: { userId: session.user.id } });
}

/**
 * Session for route handlers and other non-redirecting call sites.
 * Returns null when there is no session or the user is banned (and revokes
 * the banned user's residual sessions), so callers treat both as signed out.
 */
export async function getActiveSession(): Promise<Session | null> {
  const session = await getSession();
  if (!session) return null;
  if (isBannedSession(session)) {
    await revokeBannedSessions(session);
    return null;
  }
  return session;
}

export async function requireSession(): Promise<Session> {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }
  if (isBannedSession(session)) {
    await revokeBannedSessions(session);
    redirect("/login?reason=banned");
  }
  return session;
}

export async function requireRole(
  allowedRoles: string[]
): Promise<Session> {
  const session = await requireSession();
  const userRole = (session.user as { role?: string }).role || "member";
  if (!allowedRoles.includes(userRole)) {
    redirect("/");
  }
  return session;
}
