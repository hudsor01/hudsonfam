import { NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { PUBLIC_PHOTOS_TAG } from "@/lib/cache-tags";
import {
  getSession,
  isBannedSession,
  revokeBannedSessions,
} from "@/lib/session";
import prisma from "@/lib/prisma";
import {
  processImage,
  deleteImageFiles,
  type ImageDecodeError,
} from "@/lib/images";
import { randomUUID } from "crypto";
import { PERMISSION_DENIED_MESSAGE } from "@/lib/action-result";
import { actorFromSession, canPublish } from "@/lib/permissions";
import {
  FEATURED_SLUG,
  FEATURED_MAX,
  FEATURED_FULL_MESSAGE,
} from "@/lib/featured";
import {
  MAX_FILE_SIZE,
  MAX_REQUEST_OVERHEAD,
  UPLOAD_COPY,
} from "@/lib/upload-constants";
import { sniffImageType } from "@/lib/image-sniff";
import { parseTakenAt } from "@/lib/taken-at";
import { checkUploadLimits, recordUnusableUpload } from "@/lib/upload-limits";
import { errorCode, errorSummary } from "@/lib/error-summary";
import { uploadTextFieldsSchema } from "@/lib/schemas";
import { NOT_DELETED } from "@/lib/soft-delete";
import { tellOwner } from "@/lib/owner-notice";
import { nextSortOrder } from "@/lib/sort-order";

/**
 * resolvePublished — v6.0 default-public behavior (VIS-01 / VIS-02)
 *
 * Canonical rules for the `published` flag on a new upload:
 *   1. collectionId present → always true (collection-forced publish)
 *   2. publishedRaw missing / "on" / "true" → true (default-public)
 *   3. publishedRaw === "false" → false (explicit owner override; toggle
 *      UI removed in Phase 39, backfill of existing rows in Phase 40)
 *
 * Exported for unit testing; not a public API surface.
 */
export function resolvePublished(
  publishedRaw: string | null,
  collectionId: string | null
): boolean {
  // Rule 1: collection-forced publish
  if (collectionId) return true;
  // Rule 2 & 3: default-public — only "false" overrides
  return publishedRaw !== "false";
}

/**
 * POST /api/photos
 *
 * Upload a photo via multipart form data.
 * Auth required (owner, admin, member; not banned). Only the owner's photos are
 * published here, and only the owner can put one straight into a collection;
 * everyone else's wait for approval (INVITE-01). Featured capped at FEATURED_MAX.
 *
 * Form fields:
 *   - file: image file (required)
 *   - collectionId: collection ID to assign to (optional)
 *   - published: "true"/"false" or checkbox "on" (optional, defaults to true)
 *   - title: photo title (optional)
 *   - caption: photo caption (optional)
 *   - takenAt: camera wall-clock time "YYYY-MM-DDTHH:mm:ss" (optional)
 *   - sendId: the same uuid for every photo of one send (optional)
 *
 * Text field types and lengths are parsed (zod) right after the file check and
 * before the collection checks; a File or over-long value returns
 * 400 { error: UPLOAD_COPY.invalidFields, code: "invalid_fields" }.
 *
 * Limits: 4 MiB per file; the bytes must sniff as JPEG/PNG/WebP/GIF.
 *
 * Returns: photo metadata JSON
 */
export async function POST(request: NextRequest) {
  // Auth check — any authenticated user can upload
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // D-14/D-15: a banned user's residual session cannot upload and is revoked
  // here, same as getActiveSession/requireSession; the 403 copy is kept (T-41-29)
  if (isBannedSession(session)) {
    await revokeBannedSessions(session);
    return NextResponse.json(
      { error: PERMISSION_DENIED_MESSAGE },
      { status: 403 }
    );
  }

  // Role defaults to member; owner/admin/member may all upload without a collection
  const actor = actorFromSession(session);

  // Header-only Content-Length precheck: a cheap DoS guard ahead of the 41 D-19
  // order (401 -> 403 -> 404/403 -> 409 -> body validation), so an oversized
  // body is refused before formData() buffers it. request.formData(), the file
  // presence check and the zod text-field parse (AUTHZ-07, so a File or
  // over-long value never reaches Prisma) also run before the collection
  // checks; the checks that need the file bytes (file.size, magic-byte sniff,
  // decode) run after them.
  const contentLength = Number(request.headers.get("content-length"));
  if (
    Number.isFinite(contentLength) &&
    contentLength > MAX_FILE_SIZE + MAX_REQUEST_OVERHEAD
  ) {
    return NextResponse.json({ error: UPLOAD_COPY.tooLarge }, { status: 413 });
  }

  // Parse multipart form data
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "Invalid form data" },
      { status: 400 }
    );
  }

  const file = formData.get("file");

  // Validate file
  if (!file || !(file instanceof File)) {
    return NextResponse.json(
      { error: "No file provided" },
      { status: 400 }
    );
  }

  // AUTHZ-07: text fields are parsed before any lookup, so a File or an
  // over-long value never reaches Prisma.
  const fields = uploadTextFieldsSchema.safeParse({
    collectionId: formData.get("collectionId"),
    published: formData.get("published"),
    title: formData.get("title"),
    caption: formData.get("caption"),
    takenAt: formData.get("takenAt"),
    sendId: formData.get("sendId"),
  });
  if (!fields.success) {
    return NextResponse.json(
      { error: UPLOAD_COPY.invalidFields, code: "invalid_fields" },
      { status: 400 }
    );
  }
  const {
    collectionId,
    published: publishedRaw,
    title,
    caption,
    takenAt: takenAtRaw,
    sendId,
  } = fields.data;

  // Validate collectionId if provided. All checks run before the buffer read and
  // processImage so a rejected request never creates R2 objects.
  if (collectionId) {
    if (!canPublish(actor)) {
      return NextResponse.json({ error: PERMISSION_DENIED_MESSAGE }, { status: 403 });
    }
    const collection = await prisma.collection.findUnique({
      where: { id: collectionId },
      select: { slug: true },
    });
    if (!collection) {
      return NextResponse.json(
        { error: "Collection not found" },
        { status: 404 }
      );
    }

    // Featured cap (D-06). Best-effort under two concurrent owner uploads:
    // acceptable for a single-owner surface (RESEARCH Pattern 6). D-21: only
    // members that are not in the Trash count toward the cap.
    if (collection.slug === FEATURED_SLUG) {
      const count = await prisma.collectionPhoto.count({
        where: { collectionId, photo: NOT_DELETED },
      });
      if (count >= FEATURED_MAX) {
        return NextResponse.json(
          { error: FEATURED_FULL_MESSAGE },
          { status: 409 }
        );
      }
    }
  }

  // Body validation starts here, after the collection checks (41 D-19).
  if (file.size > MAX_FILE_SIZE) {
    return NextResponse.json({ error: UPLOAD_COPY.tooLarge }, { status: 413 });
  }

  // D-10: checked after the auth/banned/collection checks and before the file is
  // read. Every attempt counts toward the burst limit, which applies to everyone
  // (D-09); stored photos and unusable files count toward the daily cap, from
  // which the owner is exempt (D-08).
  const limit = await checkUploadLimits(prisma, actor);
  if (limit) {
    return NextResponse.json(
      { error: limit.error, code: limit.code },
      {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfterSeconds) },
      }
    );
  }

  // The owner's photos are public by default (VIS-01 / VIS-02); others wait.
  const finalPublished = canPublish(actor) && resolvePublished(publishedRaw, collectionId);

  // Generate photo ID
  const photoId = randomUUID();

  // Read file buffer
  const buffer = Buffer.from(await file.arrayBuffer());

  // UPL-02: the bytes decide, never the declared MIME type (rejects HEIC, SVG, renamed files)
  if (sniffImageType(new Uint8Array(buffer)) === null) {
    await recordUnusableUpload(prisma, actor.id);
    return NextResponse.json({ error: UPLOAD_COPY.unreadable }, { status: 400 });
  }

  // Process image (generates thumbnail + medium, saves original to Cloudflare R2)
  // Use "unassigned" as the album path segment so R2 key is originals/unassigned/<id>.webp
  let imageMetadata;
  try {
    imageMetadata = await processImage(buffer, photoId, "unassigned");
  } catch (err) {
    if (err instanceof Error && err.name === "ImageDecodeError") {
      const reason = (err as ImageDecodeError).reason;
      if (reason === "pixel_limit") {
        await recordUnusableUpload(prisma, actor.id);
        return NextResponse.json({ error: UPLOAD_COPY.tooLarge }, { status: 413 });
      }
      if (reason === "decode") {
        await recordUnusableUpload(prisma, actor.id);
        return NextResponse.json({ error: UPLOAD_COPY.unreadable }, { status: 400 });
      }
    }
    console.error("Image processing failed", {
      photoId,
      error: errorSummary(err),
    });
    return NextResponse.json({ error: UPLOAD_COPY.server }, { status: 500 });
  }

  // UPL-05: nothing async runs between processImage and this try. The sortOrder
  // read and the create (photo plus nested membership) run in one interactive
  // transaction; R2 is not transactional, so any failure from here on, the lock
  // and the sortOrder read included, triggers a compensating delete.
  let photo;
  try {
    photo = await prisma.$transaction(async (tx) => {
      // DATA-01: lock the Collection row first so concurrent uploads and adds
      // serialise, then take max(sortOrder)+1 over ALL members (trashed
      // included), never the member count.
      let sortOrder = 0;
      if (collectionId) {
        await tx.$queryRaw`SELECT 1 FROM "Collection" WHERE "id" = ${collectionId} FOR UPDATE`;
        const { _max } = await tx.collectionPhoto.aggregate({
          where: { collectionId },
          _max: { sortOrder: true },
        });
        sortOrder = nextSortOrder(_max.sortOrder);
      }
      return tx.photo.create({
        data: {
          id: photoId,
          title: title || null,
          caption: caption || null,
          published: finalPublished,
          originalPath: imageMetadata.originalPath,
          thumbnailPath: imageMetadata.thumbnailPath,
          width: imageMetadata.width,
          height: imageMetadata.height,
          // D-06: camera wall-clock time stored as a UTC-labelled Date; display with timeZone 'UTC'. Read in the browser before re-encode (the re-encode strips EXIF); validated here.
          takenAt: parseTakenAt(takenAtRaw, new Date()),
          uploadedById: session.user.id,
          ...(collectionId
            ? { collections: { create: { collectionId, sortOrder } } }
            : {}),
        },
      });
    });
  } catch (err) {
    // 50 IN-04 (T-47-34): photo id and sanitized error codes only. No object
    // keys, and no error message: a Prisma message can render the create
    // arguments, which hold the keys. The orphan sweep collects any leftovers.
    console.error("Photo save failed; removing R2 objects", {
      photoId,
      code: errorCode(err),
    });
    await deleteImageFiles(photoId, imageMetadata.originalPath).catch((e) =>
      console.error("Compensating R2 delete failed (orphans)", {
        photoId,
        code: errorCode(e),
      })
    );
    return NextResponse.json({ error: UPLOAD_COPY.server }, { status: 500 });
  }

  // DATA-08: a route handler cannot use updateTag; expire: 0 means the next
  // public read refetches instead of serving the pre-upload entry.
  revalidateTag(PUBLIC_PHOTOS_TAG, { expire: 0 });

  if (!canPublish(actor)) {
    tellOwner({ via: "relative", send: `${actor.id}|${sendId ?? ""}`, from: session.user.name });
  }

  return NextResponse.json(
    {
      id: photo.id,
      title: photo.title,
      caption: photo.caption,
      published: photo.published,
      width: photo.width,
      height: photo.height,
      takenAt: photo.takenAt,
      thumbnailUrl: `/api/images/${photo.id}?size=thumbnail`,
      mediumUrl: `/api/images/${photo.id}?size=medium`,
      originalUrl: `/api/images/${photo.id}?size=original`,
      createdAt: photo.createdAt,
    },
    { status: 201 }
  );
}
