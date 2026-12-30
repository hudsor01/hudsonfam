import { NextRequest, NextResponse } from "next/server";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import type { Readable } from "stream";
import prisma from "@/lib/prisma";
import { getActiveSession } from "@/lib/session";
import { actorFromSession } from "@/lib/permissions";
import { resolveImageKey, getS3Client } from "@/lib/images";
import {
  PUBLIC_IMAGE_HEADERS,
  AUTH_IMAGE_HEADERS,
  NO_STORE_HEADERS,
} from "@/lib/image-cache";
import { errorSummary } from "@/lib/error-summary";

// Processed images are always served as WebP; used as the fallback when the
// R2 object lacks a ContentType.
const DEFAULT_CONTENT_TYPE = "image/webp";

// 307 to the SVG placeholder; never cached so a restored object shows up.
function noStoreRedirect(request: NextRequest, photoId: string) {
  const res = NextResponse.redirect(
    new URL(`/api/images/placeholder/${photoId}`, request.url),
    307
  );
  res.headers.set("Cache-Control", "no-store");
  return res;
}

/**
 * GET /api/images/[photoId]
 *
 * Serves images from Cloudflare R2 (object storage).
 * Query params:
 *   - size: "thumbnail" | "medium" | "original" (default: "medium")
 *
 * Cache policy (SEC-02, see src/lib/image-cache.ts):
 *   - published: browser 5 min, Vercel CDN 55 min (all sizes), so deletes and
 *     unpublishes are visible within about an hour
 *   - unpublished (session required): private, no-store + X-Robots-Tag noindex
 *   - errors (400/401/404/502) and 307 redirects: no-store
 *
 * Auth: photos with `published: true` are public; unpublished photos
 *   require an authenticated, non-banned session. A trashed photo (DATA-06,
 *   D-18) is served only to an owner session, as private, no-store, noindex,
 *   so the Trash can show thumbnails; everyone else gets a no-store 404. A photo
 *   sent in from /share and not approved yet is treated the same way.
 *
 * Graceful degradation (CLOUD-03): if the R2 object is missing (NoSuchKey / 404),
 * returns a 307 redirect to /api/images/placeholder/{photoId} — which serves an
 * SVG placeholder. This covers the 1 restored NAS-era photo whose object is not in R2.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> }
) {
  const { path: pathSegments } = await params;

  if (!pathSegments || pathSegments.length === 0) {
    return NextResponse.json(
      { error: "Missing image path" },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const photoId = pathSegments[0];

  // Validate size parameter against allowed values
  const rawSize = request.nextUrl.searchParams.get("size");
  const allowedSizes = ["thumbnail", "medium", "original"] as const;
  const size =
    rawSize && allowedSizes.includes(rawSize as (typeof allowedSizes)[number])
      ? (rawSize as "thumbnail" | "medium" | "original")
      : "medium";

  // Look up photo in database
  const photo = await prisma.photo.findUnique({
    where: { id: photoId },
    select: { id: true, published: true, originalPath: true, deletedAt: true },
  });

  // Sent in from /share and not approved: for the owner only, like the Trash.
  const shared = photo
    ? null
    : await prisma.sharedPhoto.findUnique({
        where: { id: photoId },
        select: { originalPath: true },
      });

  if (!photo && !shared) {
    return NextResponse.json(
      { error: "Photo not found" },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  // DATA-06 / D-18: a trashed photo is not found for everyone but the owner,
  // members and admins included, whatever its published flag. A 404 (not the
  // placeholder redirect) so nothing about the photo leaks. The owner gets it
  // with private, no-store, noindex headers below, never publicly cacheable.
  //
  // Accepted policy (SEC-02, src/lib/image-cache.ts): a published image the
  // Vercel CDN cached before the photo was trashed can keep being served from
  // the CDN for up to 55 minutes; moving to Trash is not an instant takedown
  // (documented in docs/recovery-runbook.md).
  const ownerOnly = !photo || Boolean(photo.deletedAt);
  if (ownerOnly) {
    const session = await getActiveSession();
    if (!session || actorFromSession(session).role !== "owner") {
      return NextResponse.json(
        { error: "Photo not found" },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }
  }

  // Auth check: photos with published=true are public; unpublished photos
  // require an authenticated session. A banned user's residual session is
  // treated as no session (and revoked) via getActiveSession (D-14/D-15).
  //
  // INTENTIONAL DESIGN (single-trusted-family model): this gate is
  // authentication-only, not per-user authorization. Any logged-in family
  // member can fetch any unpublished photo by id — there is no owner/ACL check.
  // This is by design for the single-trusted-family threat model and should not
  // be flagged as an authorization gap.
  // A trashed photo already passed the stricter owner check above.
  const requiresAuth = !ownerOnly && !photo.published;

  if (requiresAuth) {
    const session = await getActiveSession();
    if (!session) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }
  }

  // Resolve R2 object key (server-generated from photoId/albumId — no client path)
  const objectKey = resolveImageKey(photoId, size, (photo ?? shared)?.originalPath);

  // Fetch from R2
  const s3 = getS3Client();
  let r2Response;
  try {
    r2Response = await s3.send(
      new GetObjectCommand({
        Bucket: process.env.R2_BUCKET!,
        Key: objectKey,
      })
    );
  } catch (err: unknown) {
    // GRACEFUL DEGRADATION (CLOUD-03 / T-30-12):
    // When R2 returns NoSuchKey (the 1 unmigrated NAS photo, or any missing
    // derivative), redirect to the SVG placeholder route. Never let this surface
    // as an unhandled 5xx — the gallery renders a placeholder instead.
    const errName = (err as { name?: string })?.name;
    const httpStatus = (err as { $metadata?: { httpStatusCode?: number } })
      ?.$metadata?.httpStatusCode;
    const isNotFound =
      errName === "NoSuchKey" ||
      errName === "NotFound" ||
      httpStatus === 404;

    if (isNotFound) {
      return noStoreRedirect(request, photoId);
    }

    // Unexpected error (auth/network) — surface as 502
    console.error("[images] R2 GetObject failed", errorSummary(err));
    return NextResponse.json(
      { error: "Image storage unavailable" },
      { status: 502, headers: NO_STORE_HEADERS }
    );
  }

  if (!r2Response.Body) {
    // Empty body — treat as missing
    return noStoreRedirect(request, photoId);
  }

  // Stream R2 body to response
  // In Node.js runtime, Body is a SdkStreamMixin / Readable; collect to buffer.
  const chunks: Uint8Array[] = [];
  for await (const chunk of r2Response.Body as Readable) {
    chunks.push(chunk as Uint8Array);
  }
  const fileBuffer = Buffer.concat(chunks);

  // Determine content type (R2 objects are all .webp for processed images)
  const contentType = r2Response.ContentType || DEFAULT_CONTENT_TYPE;

  return new NextResponse(fileBuffer, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      ...(!ownerOnly && photo.published ? PUBLIC_IMAGE_HEADERS : AUTH_IMAGE_HEADERS),
      "Content-Length": fileBuffer.length.toString(),
    },
  });
}
