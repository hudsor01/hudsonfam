// Client-only upload preparation (Phase 43, UPL-01/UPL-04, D-02/D-04/D-05).
// Imported only by upload-form.tsx. Pure helpers are unit-tested; browser
// decode/encode paths are verified in UAT.

import { UPLOAD_COPY } from "@/lib/upload-constants";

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
