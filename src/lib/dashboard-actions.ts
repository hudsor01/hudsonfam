"use server";

import { requireRole } from "@/lib/session";
import prisma from "@/lib/prisma";
import { deleteImageFiles } from "@/lib/images";
import { errorSummary } from "@/lib/error-summary";
import { revalidatePath } from "next/cache";
import { actionOk, actionError } from "@/lib/action-result";
import type { ActionResult, ActionErrorCode } from "@/lib/action-result";
import {
  TEXT_LIMITS,
  idSchema,
  banReasonSchema,
  inviteFormSchema,
  memberRoleSchema,
} from "@/lib/schemas";
import { prismaErrorCode } from "@/lib/prisma-errors";
import { inviteSignupUrl, sendInviteEmail } from "@/lib/email";

// --------------- Members (owner-only) ---------------
// D-19 / AUTHZ-07: expected failures (bad input, stale ids) return a fixed code
// (production redacts thrown server-action messages); requireRole always runs
// first, then zod parses the arguments. Unmapped failures still throw.

async function checkManageableUser(
  actorId: string,
  userId: string
): Promise<ActionErrorCode | null> {
  const target = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, role: true },
  });
  if (!target) return "NOT_FOUND";
  if (userId === actorId) return "SELF_ACCOUNT_LOCKED";
  if (target.role === "owner") return "OWNER_ACCOUNT_LOCKED";
  return null;
}

export async function updateUserRole(userId: string, role: string): Promise<ActionResult> {
  const session = await requireRole(["owner"]);
  if (!idSchema.safeParse(userId).success) return actionError("INVALID_INPUT");
  const parsed = memberRoleSchema.safeParse(role);
  if (!parsed.success) return actionError("INVALID_INPUT");

  const denied = await checkManageableUser(session.user.id, userId);
  if (denied) return actionError(denied);

  // D-14/D-15: revoke on every role change so a demotion takes effect immediately.
  try {
    await prisma.$transaction([
      prisma.user.update({
        where: { id: userId },
        data: { role: parsed.data },
      }),
      prisma.session.deleteMany({ where: { userId } }),
    ]);
  } catch (err) {
    if (prismaErrorCode(err) === "P2025") return actionError("NOT_FOUND");
    throw err;
  }
  revalidatePath("/dashboard/members");
  return actionOk();
}

export async function banUser(userId: string, reason: string): Promise<ActionResult> {
  const session = await requireRole(["owner"]);
  if (!idSchema.safeParse(userId).success) return actionError("INVALID_INPUT");
  const parsedReason = banReasonSchema.safeParse(reason);
  if (!parsedReason.success) return actionError("INVALID_INPUT");
  const trimmedReason = parsedReason.data.trim();
  if (trimmedReason.length > TEXT_LIMITS.banReason) return actionError("FIELD_TOO_LONG");

  const denied = await checkManageableUser(session.user.id, userId);
  if (denied) return actionError(denied);

  try {
    await prisma.$transaction([
      prisma.user.update({
        where: { id: userId },
        data: { banned: true, banReason: trimmedReason || null },
      }),
      prisma.session.deleteMany({ where: { userId } }),
    ]);
  } catch (err) {
    if (prismaErrorCode(err) === "P2025") return actionError("NOT_FOUND");
    throw err;
  }
  revalidatePath("/dashboard/members");
  return actionOk();
}

export async function unbanUser(userId: string): Promise<ActionResult> {
  const session = await requireRole(["owner"]);
  if (!idSchema.safeParse(userId).success) return actionError("INVALID_INPUT");
  const denied = await checkManageableUser(session.user.id, userId);
  if (denied) return actionError(denied);

  try {
    await prisma.user.update({
      where: { id: userId },
      data: { banned: false, banReason: null, banExpires: null },
    });
  } catch (err) {
    if (prismaErrorCode(err) === "P2025") return actionError("NOT_FOUND");
    throw err;
  }
  revalidatePath("/dashboard/members");
  return actionOk();
}

export async function deletePhoto(id: string): Promise<ActionResult> {
  await requireRole(["owner", "admin"]);
  if (!idSchema.safeParse(id).success) return actionError("INVALID_INPUT");

  // Read paths before deletion so we can clean R2 objects
  const photo = await prisma.photo.findUnique({
    where: { id },
    select: { originalPath: true, thumbnailPath: true },
  });
  if (!photo) return actionError("NOT_FOUND");

  try {
    await prisma.photo.delete({ where: { id } });
  } catch (err) {
    // A concurrent delete removed the row between findUnique and delete (P2025).
    // That request owns the R2 cleanup, so report NOT_FOUND and touch nothing.
    if (prismaErrorCode(err) === "P2025") return actionError("NOT_FOUND");
    throw err;
  }

  // UPL-05: the DB row is the commit point (CollectionPhoto rows cascade; Collection.coverPhotoId is nulled by the FK from migration 20261211120000 once applied). R2 objects are removed best-effort; orphans are logged, never a dangling row.
  if (photo.originalPath) {
    try {
      await deleteImageFiles(id, photo.originalPath);
    } catch (err) {
      console.error(
        "deletePhoto: R2 cleanup failed (orphans)",
        { id, originalPath: photo.originalPath },
        errorSummary(err)
      );
    }
  }

  revalidatePath("/dashboard/photos");
  revalidatePath("/photos");
  return actionOk();
}

// --------------- Invites ---------------

export async function createInvite(
  formData: FormData
): Promise<ActionResult<{ token: string; inviteUrl: string | null; emailed: boolean }>> {
  const session = await requireRole(["owner"]);
  if (!(formData instanceof FormData)) return actionError("INVALID_INPUT");
  // formData.get returns a File for file parts; only a string email is valid.
  const raw = formData.get("email");
  if (typeof raw !== "string") return actionError("INVITE_EMAIL_INVALID");
  // D-03/D-10: email required; invites always grant member (any role field is ignored).
  const parsed = inviteFormSchema.safeParse({ email: raw });
  if (!parsed.success) return actionError("INVITE_EMAIL_INVALID");

  const token = crypto.randomUUID();
  const email = parsed.data.email.toLowerCase();
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + 7); // 7 day expiry

  await prisma.inviteToken.create({
    data: {
      token,
      email,
      role: "member",
      expiresAt,
      createdBy: session.user.id,
    },
  });

  revalidatePath("/dashboard/members");
  // D-29/D-31: email the link; the invite stands whether or not the send works.
  const inviteUrl = inviteSignupUrl(token);
  const emailed = inviteUrl ? await sendInviteEmail(email, inviteUrl, token) : false;
  return actionOk({ token, inviteUrl, emailed });
}

export async function deleteInvite(id: string): Promise<ActionResult> {
  await requireRole(["owner"]);
  if (!idSchema.safeParse(id).success) return actionError("INVALID_INPUT");
  try {
    await prisma.inviteToken.delete({ where: { id } });
  } catch (err) {
    if (prismaErrorCode(err) === "P2025") return actionError("NOT_FOUND");
    throw err;
  }
  revalidatePath("/dashboard/members");
  return actionOk();
}
