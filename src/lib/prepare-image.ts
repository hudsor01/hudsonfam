// Client-only upload preparation (Phase 43, UPL-01/UPL-04, D-02/D-04/D-05).
// Used by the dashboard upload form and /share. Pure helpers are unit-tested; browser
// decode/encode paths are verified in UAT.

import { UPLOAD_COPY } from "@/lib/upload-constants";
import { exifDateToTakenAt } from "@/lib/taken-at";

export const MAX_EDGE = 2400;
export const TARGET_BYTES = Math.floor(3.8 * 1024 * 1024);
export const JPEG_QUALITIES = [0.9, 0.8, 0.7] as const;
export const SCALE_STEP = 0.85;
export const MIN_EDGE = 600;

export function computeTargetSize(
  width: number,
  height: number,
  maxEdge: number = MAX_EDGE,
): { width: number; height: number } {
  const long = Math.max(width, height);
  if (long <= maxEdge) return { width, height };
  const scale = maxEdge / long;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/** Bytes read from the file head to route the decode (WR-03). */
export const HEAD_BYTES = 32;

const HEIC_BRANDS = new Set([
  "heic",
  "heix",
  "hevc",
  "hevx",
  "heim",
  "heis",
  "hevm",
  "hevs",
]);
// Generic HEIF/MIAF brands: AVIF encoders use them too.
const GENERIC_HEIF_BRANDS = new Set(["mif1", "msf1"]);
const AVIF_BRANDS = new Set(["avif", "avis"]);

function ascii(bytes: Uint8Array, start: number, end: number): string {
  let out = "";
  for (let i = start; i < end; i++) out += String.fromCharCode(bytes[i]);
  return out;
}

/** Major and compatible brands of a leading ISO-BMFF `ftyp` box, or null. */
function ftypBrands(head: Uint8Array): string[] | null {
  if (head.length < 12 || ascii(head, 4, 8) !== "ftyp") return null;
  const boxSize =
    ((head[0] << 24) | (head[1] << 16) | (head[2] << 8) | head[3]) >>> 0;
  // size 0 = box runs to end of file; otherwise stop at the box or the bytes read.
  const end = boxSize === 0 ? head.length : Math.min(head.length, boxSize);
  const brands = [ascii(head, 8, 12)];
  for (let i = 16; i + 4 <= end; i += 4) brands.push(ascii(head, i, i + 4));
  return brands;
}

/**
 * True when the file bytes are HEIC/HEIF: an `ftyp` box whose major or a
 * compatible brand is a HEVC-coded HEIF brand, or the generic mif1/msf1 with no
 * avif/avis brand present. The bytes decide, never the name or MIME (WR-03).
 */
export function isHeicBrand(head: Uint8Array): boolean {
  const brands = ftypBrands(head);
  if (!brands) return false;
  if (brands.some((b) => HEIC_BRANDS.has(b))) return true;
  if (!brands.some((b) => GENERIC_HEIF_BRANDS.has(b))) return false;
  return !brands.some((b) => AVIF_BRANDS.has(b));
}

/**
 * Pick-time hint from name/MIME, used only to skip the blob-URL preview for
 * files the browser most likely cannot render. Never used to route decoding.
 */
export function isHeicLike(file: { name: string; type: string }): boolean {
  if (file.type === "image/heic" || file.type === "image/heif") return true;
  return /\.(heic|heif)$/i.test(file.name);
}

export type FailReason =
  | "too_large"
  | "unreadable"
  | "invalid_fields"
  | "heic"
  | "daily_limit"
  | "burst_limit"
  | "network"
  | "server"
  | { passthrough: string };

export function reasonCopy(reason: FailReason): string {
  if (typeof reason === "object") return reason.passthrough;
  switch (reason) {
    case "too_large":
      return UPLOAD_COPY.tooLarge;
    case "unreadable":
      return UPLOAD_COPY.unreadable;
    case "invalid_fields":
      return UPLOAD_COPY.invalidFields;
    case "heic":
      return UPLOAD_COPY.heic;
    case "daily_limit":
      return UPLOAD_COPY.dailyLimit;
    case "burst_limit":
      return UPLOAD_COPY.burstLimit;
    case "network":
      return UPLOAD_COPY.network;
    case "server":
      return UPLOAD_COPY.server;
  }
}

export type UploadedPhoto = { id: string; thumbnailUrl: string };
export type UploadOutcome =
  | { ok: true; photo: UploadedPhoto }
  | { ok: false; reason: FailReason; retryAfterMs?: number };

async function safeJson(res: Response): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await res.json();
    return body && typeof body === "object"
      ? (body as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function retryAfterMs(res: Response): number {
  const raw = res.headers.get("retry-after");
  const secs = raw === null ? NaN : Number(raw);
  if (!Number.isFinite(secs)) return 60_000;
  return Math.min(120_000, Math.max(1_000, Math.round(secs * 1000)));
}

export async function classifyResponse(res: Response): Promise<UploadOutcome> {
  // Platform 413 is not JSON: decide before touching the body.
  if (res.status === 413) return { ok: false, reason: "too_large" };

  if (res.ok) {
    const body = await safeJson(res);
    if (body && typeof body.id === "string" && typeof body.thumbnailUrl === "string") {
      return { ok: true, photo: { id: body.id, thumbnailUrl: body.thumbnailUrl } };
    }
    return { ok: false, reason: "server" };
  }

  if (res.status === 429) {
    const body = await safeJson(res);
    if (body?.code === "daily_limit") return { ok: false, reason: "daily_limit" };
    if (body?.code === "burst_limit") {
      return { ok: false, reason: "burst_limit", retryAfterMs: retryAfterMs(res) };
    }
    return { ok: false, reason: "server" };
  }

  if (res.status === 400) {
    const body = await safeJson(res);
    if (body?.code === "invalid_fields") {
      return { ok: false, reason: "invalid_fields" };
    }
    return { ok: false, reason: "unreadable" };
  }

  if (res.status >= 400 && res.status < 500) {
    const body = await safeJson(res);
    if (body && typeof body.error === "string" && body.error) {
      return { ok: false, reason: { passthrough: body.error } };
    }
  }
  return { ok: false, reason: "server" };
}

export class PrepareError extends Error {
  readonly reason: "too_large" | "unreadable" | "heic";
  constructor(reason: "too_large" | "unreadable" | "heic") {
    super(reason);
    this.name = "PrepareError";
    this.reason = reason;
  }
}

export type PreparedFile = { blob: Blob; takenAt: string | null; fileName: string };

type PrepareHooks = {
  onConverterLoading?: () => void;
  onConverting?: () => void;
};

type DecodedImage = {
  source: CanvasImageSource;
  width: number;
  height: number;
  close: () => void;
};

// Only the Exif IFD's DateTimeOriginal is read. The pick sits on the `exif`
// block because exifr's lite build throws on the top-level `pick` option.
// reviveValues:false keeps the raw camera string; the default would apply the
// browser timezone and break D-06.
export function exifDateOptions() {
  return {
    exif: { pick: ["DateTimeOriginal"] },
    gps: false,
    interop: false,
    ifd1: false,
    reviveValues: false,
  };
}

// Camera wall-clock date from the ORIGINAL file, before any conversion strips EXIF.
async function readTakenAt(file: File): Promise<string | null> {
  try {
    const exifr = (await import("exifr/dist/lite.esm.mjs")).default;
    const result = await exifr.parse(file, exifDateOptions());
    return exifDateToTakenAt(result?.DateTimeOriginal);
  } catch {
    return null;
  }
}

function fromBitmap(bitmap: ImageBitmap): DecodedImage {
  return {
    source: bitmap,
    width: bitmap.width,
    height: bitmap.height,
    close: () => bitmap.close(),
  };
}

// Converter is imported once per page session, and only when a HEIC file
// cannot be decoded natively. The hooks fire only on this path, so the
// "Loading converter..." / "Converting" captions mean heic-to is in use.
let heicLoaded = false;

async function decodeWithConverter(
  file: File,
  hooks?: PrepareHooks,
): Promise<DecodedImage> {
  try {
    if (!heicLoaded) hooks?.onConverterLoading?.();
    // The default build needs eval, which the site's security policy blocks.
    const mod = await import("heic-to/csp");
    heicLoaded = true;
    hooks?.onConverting?.();
    const bitmap = await mod.heicTo({ blob: file, type: "bitmap" });
    return fromBitmap(bitmap);
  } catch {
    throw new PrepareError("heic");
  }
}

// Safari 17+ decodes HEIC natively, so try that first; the WASM converter
// (about 3 MB, higher memory peak) is the fallback for other browsers.
async function decodeHeic(file: File, hooks?: PrepareHooks): Promise<DecodedImage> {
  try {
    return fromBitmap(
      await createImageBitmap(file, { imageOrientation: "from-image" }),
    );
  } catch {
    return decodeWithConverter(file, hooks);
  }
}

async function decodeStandard(file: File): Promise<DecodedImage> {
  try {
    return fromBitmap(
      await createImageBitmap(file, { imageOrientation: "from-image" }),
    );
  } catch {
    // fall through to the HTMLImageElement path
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return {
      source: img,
      width: img.naturalWidth,
      height: img.naturalHeight,
      close: () => {},
    };
  } catch {
    throw new PrepareError("unreadable");
  } finally {
    URL.revokeObjectURL(url);
  }
}

type AnyCanvas = OffscreenCanvas | HTMLCanvasElement;
type AnyContext = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;

function makeCanvas(width: number, height: number): AnyCanvas {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(width, height);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

async function encodeJpeg(canvas: AnyCanvas, quality: number): Promise<Blob> {
  if ("convertToBlob" in canvas) {
    return canvas.convertToBlob({ type: "image/jpeg", quality });
  }
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new PrepareError("unreadable"))),
      "image/jpeg",
      quality,
    );
  });
}

async function encodeUnderTarget(image: DecodedImage): Promise<Blob> {
  let size = computeTargetSize(image.width, image.height);
  const canvas = makeCanvas(size.width, size.height);
  try {
    let first = true;
    for (;;) {
      canvas.width = size.width;
      canvas.height = size.height;
      const ctx = canvas.getContext("2d") as AnyContext | null;
      if (!ctx) throw new PrepareError("unreadable");
      // Resizing a canvas resets context state, so set smoothing on every pass.
      // The default "low" quality aliases at 2-3x downscales, and under D-01
      // this output is the stored original.
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      // JPEG has no alpha: flatten onto white.
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, size.width, size.height);
      ctx.drawImage(image.source, 0, 0, size.width, size.height);

      const qualities = first ? JPEG_QUALITIES : ([0.8] as const);
      for (const q of qualities) {
        const blob = await encodeJpeg(canvas, q);
        if (blob.size <= TARGET_BYTES) return blob;
      }
      first = false;
      size = {
        width: Math.max(1, Math.round(size.width * SCALE_STEP)),
        height: Math.max(1, Math.round(size.height * SCALE_STEP)),
      };
      if (Math.max(size.width, size.height) < MIN_EDGE) {
        throw new PrepareError("too_large");
      }
    }
  } finally {
    // iOS memory: release the backing store.
    canvas.width = 1;
    canvas.height = 1;
  }
}

export async function prepareFile(
  file: File,
  hooks?: PrepareHooks,
): Promise<PreparedFile> {
  const takenAt = await readTakenAt(file);

  let head: Uint8Array | null;
  try {
    head = new Uint8Array(await file.slice(0, HEAD_BYTES).arrayBuffer());
  } catch {
    head = null;
  }

  // The bytes decide: a JPEG named .heic takes the normal path.
  const image =
    head && isHeicBrand(head)
      ? await decodeHeic(file, hooks)
      : await decodeStandard(file);

  try {
    const blob = await encodeUnderTarget(image);
    return {
      blob,
      takenAt,
      fileName: file.name.replace(/\.[^/.]+$/, "") + ".jpg",
    };
  } finally {
    image.close();
  }
}
