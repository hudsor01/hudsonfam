// Client-only upload preparation (Phase 43, UPL-01/UPL-04, D-02/D-04/D-05).
// Imported only by upload-form.tsx. Pure helpers are unit-tested; browser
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

const HEIC_BRANDS = new Set([
  "heic",
  "heix",
  "hevc",
  "hevx",
  "heim",
  "heis",
  "hevm",
  "hevs",
  "mif1",
  "msf1",
]);

function ascii(bytes: Uint8Array, start: number, end: number): string {
  let out = "";
  for (let i = start; i < end; i++) out += String.fromCharCode(bytes[i]);
  return out;
}

export function isHeicBrand(head: Uint8Array): boolean {
  if (head.length < 12) return false;
  if (ascii(head, 4, 8) !== "ftyp") return false;
  return HEIC_BRANDS.has(ascii(head, 8, 12));
}

export function isHeicLike(
  file: { name: string; type: string },
  head?: Uint8Array,
): boolean {
  if (head && isHeicBrand(head)) return true;
  if (file.type === "image/heic" || file.type === "image/heif") return true;
  return /\.(heic|heif)$/i.test(file.name);
}

export type FailReason =
  | "too_large"
  | "unreadable"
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

  if (res.status === 400) return { ok: false, reason: "unreadable" };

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

// Camera wall-clock date from the ORIGINAL file, before any conversion strips
// EXIF. reviveValues:false keeps the raw camera string; the default would apply
// the browser timezone and break D-06.
async function readTakenAt(file: File): Promise<string | null> {
  try {
    const exifr = (await import("exifr/dist/lite.esm.mjs")).default;
    const result = await exifr.parse(file, {
      pick: ["DateTimeOriginal"],
      reviveValues: false,
    });
    return exifDateToTakenAt(result?.DateTimeOriginal);
  } catch {
    return null;
  }
}

// Converter is imported once per page session, and only when a HEIC is picked.
let heicLoaded = false;

async function decodeHeic(file: File, hooks?: PrepareHooks): Promise<DecodedImage> {
  try {
    if (!heicLoaded) hooks?.onConverterLoading?.();
    const mod = await import("heic-to");
    heicLoaded = true;
    hooks?.onConverting?.();
    const bitmap = await mod.heicTo({ blob: file, type: "bitmap" });
    return {
      source: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      close: () => bitmap.close(),
    };
  } catch {
    throw new PrepareError("heic");
  }
}

async function decodeStandard(file: File): Promise<DecodedImage> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    return {
      source: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      close: () => bitmap.close(),
    };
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

  let head: Uint8Array | undefined;
  try {
    head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  } catch {
    head = undefined;
  }

  const image = isHeicLike(file, head)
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
