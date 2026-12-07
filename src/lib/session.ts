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

export async function requireSession(): Promise<Session> {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }
  // D-14/D-15: defense in depth for any residual session of a banned user.
  // A Server Component cannot clear cookies; deleting the rows is enough
  // because cookieCache is off (41-01), so the next request finds no session.
  if ((session.user as { banned?: boolean | null }).banned === true) {
    await prisma.session.deleteMany({ where: { userId: session.user.id } });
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
