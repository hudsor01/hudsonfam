import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { errorCode } from "@/lib/error-summary";
import { sniffImageType } from "@/lib/image-sniff";
import { deleteImageFiles, ImageDecodeError, processImage } from "@/lib/images";
import { tellOwner } from "@/lib/owner-notice";
import prisma from "@/lib/prisma";
import { SHARED_PHOTOS_MAX } from "@/lib/shared-item";
import { allowShare, SHARE_COPY, SHARED_STORE_MAX, stillOpen } from "@/lib/shared-items";
import { parseTakenAt } from "@/lib/taken-at";
import { MAX_FILE_SIZE, MAX_REQUEST_OVERHEAD, UPLOAD_COPY } from "@/lib/upload-constants";

const refuse = (error: string, status: number) => NextResponse.json({ error }, { status });

const fieldsSchema = z.object({
  file: z.instanceof(File),
  itemId: z.uuid(),
  takenAt: z.string().max(32).nullable(),
});

/**
 * POST /api/share/photo: one photo for an item just sent to /api/share. It gets
 * the same checks as a signed-in upload (src/app/api/photos/route.ts), and stays
 * in SharedPhoto, which only the owner can see, until it is approved.
 */
export async function POST(request: NextRequest) {
  if (!(Number(request.headers.get("content-length")) <= MAX_FILE_SIZE + MAX_REQUEST_OVERHEAD)) {
    return refuse(UPLOAD_COPY.tooLarge, 413);
  }
  const form = await request.formData().catch(() => null);
  const parsed = fieldsSchema.safeParse({
    file: form?.get("file"),
    itemId: form?.get("itemId"),
    takenAt: form?.get("takenAt") ?? null,
  });
  if (!parsed.success) return refuse(UPLOAD_COPY.invalidFields, 400);
  const { file, itemId, takenAt } = parsed.data;
  if (file.size > MAX_FILE_SIZE) return refuse(UPLOAD_COPY.tooLarge, 413);

  const id = randomUUID();
  let saved: Awaited<ReturnType<typeof processImage>> | null = null;
  try {
    const open = await prisma.sharedItem.count({ where: stillOpen(itemId) });
    if (!open) return refuse(SHARE_COPY.closed, 409);
    if (!(await allowShare("photo", request))) return refuse(SHARE_COPY.limit, 429);
    if ((await prisma.sharedPhoto.count()) >= SHARED_STORE_MAX) return refuse(SHARE_COPY.full, 429);

    const buffer = Buffer.from(await file.arrayBuffer());
    if (sniffImageType(new Uint8Array(buffer)) === null) return refuse(UPLOAD_COPY.unreadable, 400);
    saved = await processImage(buffer, id, "unassigned");
    const { originalPath, thumbnailPath, width, height } = saved;

    const problem = await prisma.$transaction(async (tx) => {
      // The owner may be approving or declining it at this moment.
      await tx.$queryRaw`SELECT 1 FROM "SharedItem" WHERE "id" = ${itemId} FOR UPDATE`;
      if (!(await tx.sharedItem.count({ where: stillOpen(itemId) }))) return SHARE_COPY.closed;
      if ((await tx.sharedPhoto.count({ where: { itemId } })) >= SHARED_PHOTOS_MAX) {
        return `You can send ${SHARED_PHOTOS_MAX} photos at a time. Send the rest separately.`;
      }
      await tx.sharedPhoto.create({
        data: { id, itemId, originalPath, thumbnailPath, width, height, takenAt: parseTakenAt(takenAt, new Date()) },
      });
      return null;
    });
    if (!problem) {
      tellOwner({ via: "share", send: itemId });
      return NextResponse.json({ ok: true }, { status: 201 });
    }
    await removeFiles(id, originalPath);
    return refuse(problem, 409);
  } catch (err) {
    if (err instanceof ImageDecodeError) {
      return err.reason === "pixel_limit"
        ? refuse(UPLOAD_COPY.tooLarge, 413)
        : refuse(UPLOAD_COPY.unreadable, 400);
    }
    if (saved) await removeFiles(id, saved.originalPath);
    console.error("share: photo failed", { code: errorCode(err) });
    return refuse(UPLOAD_COPY.server, 500);
  }
}

/** Best effort: the daily sweep collects what is left. */
const removeFiles = (id: string, originalPath: string) =>
  deleteImageFiles(id, originalPath).catch((e) =>
    console.error("share: photo cleanup failed", { code: errorCode(e) }),
  );
