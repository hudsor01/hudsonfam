import "server-only";
import sharp, { type Sharp, type OutputInfo } from "sharp";
import {
  S3Client,
  PutObjectCommand,
  DeleteObjectsCommand,
} from "@aws-sdk/client-s3";
import { errorSummary } from "@/lib/error-summary";

// ---------------------------------------------------------------------------
// R2 client — configured from env; region must be "auto" for Cloudflare R2
// ---------------------------------------------------------------------------

/**
 * Normalize an R2 endpoint by stripping a trailing `/<bucket>` path segment.
 *
 * Guards against R2_ENDPOINT being set as
 *   https://<account>.r2.cloudflarestorage.com/<bucket>
 * which causes the SDK to build `/bucket/bucket/key` URLs → NoSuchKey on every
 * request. Robust to the common copy-paste variants of that mis-configuration:
 *   - exact `/<bucket>`
 *   - `/<bucket>/` (trailing slash)
 *   - `/<bucket>?query` (query string)
 * Returns an origin-only (or path-trimmed) endpoint. Falls back to the raw
 * input if it cannot be parsed as a URL.
 */
export function normalizeR2Endpoint(rawEndpoint: string, bucket: string): string {
  try {
    const u = new URL(rawEndpoint);
    // Strip a single trailing /<bucket> path segment (with or without trailing slash)
    const segments = u.pathname.split("/").filter(Boolean);
    if (segments.length && segments[segments.length - 1] === bucket) {
      segments.pop();
    }
    u.pathname = segments.length ? "/" + segments.join("/") : "/";
    u.search = "";
    // R2 virtual-host vs path-style only needs origin; drop trailing slash
    return u.pathname === "/" ? u.origin : u.origin + u.pathname.replace(/\/$/, "");
  } catch {
    return rawEndpoint;
  }
}

function getR2Client(): S3Client {
  const rawEndpoint = process.env.R2_ENDPOINT!;
  const bucket = process.env.R2_BUCKET!;
  const endpoint = normalizeR2Endpoint(rawEndpoint, bucket);

  return new S3Client({
    region: "auto",
    endpoint,
    credentials: {
      accessKeyId: process.env.R2_ACCESS_KEY_ID!,
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
    },
  });
}

const R2_BUCKET = () => process.env.R2_BUCKET!;

// ---------------------------------------------------------------------------
// Exports
// ---------------------------------------------------------------------------

/** Target sizes. Originals are capped on the long edge (D-02); thumbnails are 800 wide (D-03). */
export const IMAGE_SIZES = { originalMaxEdge: 2400, medium: 1200, thumbnail: 800 } as const;

export interface ImageMetadata {
  originalPath: string;
  thumbnailPath: string;
  mediumPath: string;
  width: number;
  height: number;
}

/** Thrown when uploaded bytes cannot be decoded safely (UPL-02). */
export class ImageDecodeError extends Error {
  readonly name = "ImageDecodeError";
  readonly reason: "pixel_limit" | "decode";
  constructor(reason: "pixel_limit" | "decode", options?: { cause?: unknown }) {
    super(`Image rejected: ${reason}`, options);
    this.reason = reason;
  }
}

/**
 * Upload decode budget (UPL-02, WR-04): the browser never sends more than
 * originalMaxEdge on the long edge, so a 2400x2400 square is the largest input
 * the upload form can produce. Anything larger did not come from the form, and
 * this caps a direct POST at about 6 MP of decode work per request.
 */
export const MAX_UPLOAD_INPUT_PIXELS =
  IMAGE_SIZES.originalMaxEdge * IMAGE_SIZES.originalMaxEdge;

// sharp 0.35 dropped the old boolean fail option in favour of failOn.
// 'error' rejects truncated/corrupt input; the pixel limit bounds decompression bombs (UPL-02).
const SHARP_INPUT_OPTIONS = {
  limitInputPixels: MAX_UPLOAD_INPUT_PIXELS,
  failOn: "error",
} as const;

// Stored originals are trusted, already-written objects. The pre-phase-43
// pipeline capped width only (resize(2400, null)), so a legacy portrait original
// can be 2400x3200; the backfill keeps the 40 MP bomb guard instead of the
// upload budget so it can still read them.
const STORED_INPUT_OPTIONS = { limitInputPixels: 40_000_000, failOn: "error" } as const;

/** Shared thumbnail encode: 800 wide WebP q80, never enlarged. */
function encodeThumbnail(pipeline: Sharp): Promise<Buffer> {
  return pipeline
    .resize({ width: IMAGE_SIZES.thumbnail, withoutEnlargement: true })
    .webp({ quality: 80 })
    .toBuffer();
}

/**
 * Build an 800px WebP thumbnail from a stored image. Used by
 * scripts/regen-thumbnails.ts (D-03); stored originals carry no EXIF so
 * rotate() is a no-op kept for the orientation invariant.
 */
export async function buildThumbnail(source: Buffer): Promise<Buffer> {
  return encodeThumbnail(sharp(source, STORED_INPUT_OPTIONS).rotate());
}

/**
 * Process an uploaded image and write original + derivatives to Cloudflare R2.
 * The input is decoded once at full resolution; all three outputs are encoded
 * from that raw buffer (UPL-02).
 *
 * R2 key layout:
 *   originals/{albumId}/{photoId}.webp  — 2400px long edge max, WebP q85
 *   derived/{photoId}-thumbnail.webp    — 800px wide, WebP q80
 *   derived/{photoId}-medium.webp       — 1200px wide, WebP q85
 *
 * Returns ImageMetadata whose originalPath/thumbnailPath/mediumPath are R2 object
 * keys (NOT URLs or filesystem paths). The /api/images/[...path] route uses these
 * keys to fetch from R2 via GetObjectCommand. If any write fails, objects already
 * written are removed (best effort) and the original error is rethrown (UPL-05).
 */
export async function processImage(
  buffer: Buffer,
  photoId: string,
  albumId: string
): Promise<ImageMetadata> {
  // .rotate() (no args) bakes in EXIF orientation before resize — WebP output
  // drops the EXIF tag, so without this, phone photos land sideways.
  let data: Buffer;
  let info: OutputInfo;
  try {
    ({ data, info } = await sharp(buffer, SHARP_INPUT_OPTIONS)
      .rotate()
      .resize({
        width: IMAGE_SIZES.originalMaxEdge,
        height: IMAGE_SIZES.originalMaxEdge,
        fit: "inside",
        withoutEnlargement: true,
      })
      .raw()
      .toBuffer({ resolveWithObject: true }));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new ImageDecodeError(/pixel limit/i.test(msg) ? "pixel_limit" : "decode", {
      cause: err,
    });
  }

  const raw = { raw: { width: info.width, height: info.height, channels: info.channels } };

  const s3 = getR2Client();
  const bucket = R2_BUCKET();

  // R2 object keys
  const originalKey = `originals/${albumId}/${photoId}.webp`;
  const thumbnailKey = `derived/${photoId}-thumbnail.webp`;
  const mediumKey = `derived/${photoId}-medium.webp`;

  const put = (Key: string, Body: Buffer) =>
    s3.send(new PutObjectCommand({ Bucket: bucket, Key, Body, ContentType: "image/webp" }));

  try {
    const originalBuffer = await sharp(data, raw).webp({ quality: 85 }).toBuffer();
    await put(originalKey, originalBuffer);

    const thumbnailBuffer = await encodeThumbnail(sharp(data, raw));
    await put(thumbnailKey, thumbnailBuffer);

    const mediumBuffer = await sharp(data, raw)
      .resize({ width: IMAGE_SIZES.medium, withoutEnlargement: true })
      .webp({ quality: 85 })
      .toBuffer();
    await put(mediumKey, mediumBuffer);
  } catch (err) {
    await deleteImageFiles(photoId, originalKey).catch((e) =>
      console.error("processImage: cleanup after failed write failed", {
        photoId,
        error: errorSummary(e),
      })
    );
    throw err;
  }

  return {
    originalPath: originalKey,
    thumbnailPath: thumbnailKey,
    mediumPath: mediumKey,
    width: info.width,
    height: info.height,
  };
}

/**
 * Resolve the R2 object key for a given photo ID and size.
 * Replaces the old resolveImagePath (filesystem-based) function.
 *
 * The function name changes to resolveImageKey; the signature shape is preserved
 * so existing call sites only need a rename.
 */
export function resolveImageKey(
  photoId: string,
  size: "thumbnail" | "medium" | "original",
  originalKey?: string
): string {
  switch (size) {
    case "thumbnail":
      return `derived/${photoId}-thumbnail.webp`;
    case "medium":
      return `derived/${photoId}-medium.webp`;
    case "original":
      // Fall back to medium key when no original key available (NAS-era path)
      return originalKey && !originalKey.startsWith("/data/")
        ? originalKey
        : `derived/${photoId}-medium.webp`;
    default:
      return `derived/${photoId}-medium.webp`;
  }
}

/**
 * Delete all three R2 objects for a photo (original + thumbnail + medium).
 *
 * Batch DeleteObjects never throws NoSuchKey: per S3/R2 semantics, missing keys
 * are reported as successful deletes, and genuine per-object failures come back
 * in the response's Errors[] array. We therefore set Quiet: false and inspect
 * result.Errors, ignoring NoSuchKey/NotFound (a missing key is not a failure)
 * and throwing on any real per-object error so partial failures are not masked.
 */
export async function deleteImageFiles(
  photoId: string,
  originalKey: string
): Promise<void> {
  const s3 = getR2Client();
  const bucket = R2_BUCKET();

  // Derive the keys to delete
  const derivedOriginalKey =
    originalKey && !originalKey.startsWith("/data/")
      ? originalKey
      : `originals/unassigned/${photoId}.webp`;

  const result = await s3.send(
    new DeleteObjectsCommand({
      Bucket: bucket,
      Delete: {
        Objects: [
          { Key: derivedOriginalKey },
          { Key: `derived/${photoId}-thumbnail.webp` },
          { Key: `derived/${photoId}-medium.webp` },
        ],
        Quiet: false,
      },
    })
  );

  // A missing key is not an error; surface any genuine per-object failure.
  const realErrors = (result.Errors ?? []).filter(
    (e) => e.Code !== "NoSuchKey" && e.Code !== "NotFound"
  );
  if (realErrors.length) {
    // Error codes only: callers log this message, and logs never carry R2
    // object keys or provider messages (T-47-34).
    const codes = [...new Set(realErrors.map((e) => e.Code ?? "Unknown"))].join(",");
    throw new Error(`DeleteObjects failed for ${realErrors.length} object(s): ${codes}`);
  }
}

/**
 * Get the R2 S3 client for external use (e.g., the image read route).
 */
export function getS3Client(): S3Client {
  return getR2Client();
}
