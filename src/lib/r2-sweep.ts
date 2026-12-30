import "server-only";

// DATA-06 / Phase 50 D-07..D-09: R2 orphan sweep. purgePhotos deletes the DB row
// first (a concurrent Restore wins, phase 47 D-09) and cleans R2 afterwards; if
// that cleanup fails the objects are left behind. This sweep is the durable
// fallback: it removes objects whose Photo row no longer exists.
//
// An object is deleted only when ALL of these hold:
//   - its key lives under originals/ or derived/ and parses to a photo id;
//   - no Photo or SharedPhoto row (trashed rows included) has that id;
//   - no Photo row stores that key (originalPath / thumbnailPath);
//   - LastModified is older than SWEEP_MIN_AGE_MS (an upload PUTs its objects
//     before the row is created, so a fresh object may legitimately have none).
// Verified: only Photo and SharedPhoto store R2 keys, and a SharedPhoto's keys
// always hold its own id. Collection, CollectionPhoto, InviteToken,
// User, Session, Account, Verification and RateLimit have no key columns, and
// the memorial is a surface Collection that references Photo rows.
//
// IN-01 (bounded scan without a stored cursor): each prefix is read at most
// SWEEP_MAX_PAGES pages per run. When the Photo table is larger than one run's
// page budget, the scan starts after the key of the photo at a day-derived
// offset (half a window further each UTC day), reads to the end of the prefix,
// then wraps to the start and stops at that key. Successive runs therefore
// cover different ranges and every key is reached within a few days. The
// start point only chooses which objects are examined; every deletion rule
// below applies unchanged.
//
// Nothing is deleted unless the whole bounded scan and every database check
// succeeded. Results and errors carry counts and sanitized codes only, never
// object keys or photo ids (T-47-34); this module never logs.

import { DeleteObjectsCommand, ListObjectsV2Command } from "@aws-sdk/client-s3";
import { errorCode } from "@/lib/error-summary";
import { getS3Client } from "@/lib/images";
import prisma from "@/lib/prisma";

export const SWEEP_PREFIXES = ["originals/", "derived/"] as const;
export type SweepPrefix = (typeof SWEEP_PREFIXES)[number];
export const SWEEP_MIN_AGE_MS = 48 * 60 * 60 * 1000;
export const SWEEP_PAGE_SIZE = 1000;
/** Per prefix per run. */
export const SWEEP_MAX_PAGES = 20;
/** Per run. */
export const SWEEP_MAX_DELETES = 1000;
export const SWEEP_MAX_ORPHAN_RATIO = 0.5;
export const SWEEP_REQUIRED_ENV = [
  "DATABASE_URL",
  "R2_ENDPOINT",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "R2_BUCKET",
] as const;

/** Names (never values) of required vars that are unset or blank. */
export function missingSweepEnv(env: Record<string, string | undefined>): string[] {
  return SWEEP_REQUIRED_ENV.filter((name) => !env[name]?.trim());
}

const ID = "[A-Za-z0-9_-]{1,64}";
const ORIGINAL_KEY = new RegExp(`^originals/${ID}/(${ID})\\.webp$`);
const DERIVED_KEY = new RegExp(`^derived/(${ID})-(?:thumbnail|medium)\\.webp$`);

/** Parses a known R2 key layout to its photo id; null for anything else. */
export function parseSweepKey(
  key: string,
): { prefix: "originals" | "derived"; photoId: string } | null {
  const original = ORIGINAL_KEY.exec(key);
  if (original) return { prefix: "originals", photoId: original[1] };
  const derived = DERIVED_KEY.exec(key);
  if (derived) return { prefix: "derived", photoId: derived[1] };
  return null;
}

export type SweepObject = { key: string; lastModified?: Date };

export type SweepIO = {
  /** startAfter applies to the first page only (S3 ignores it with a token). */
  listPage(
    prefix: string,
    token?: string,
    startAfter?: string,
  ): Promise<{ objects: SweepObject[]; nextToken?: string }>;
  /** A key at or before the offset-th photo's objects under prefix, in key order. */
  startKeyAt(prefix: SweepPrefix, offset: number): Promise<string | undefined>;
  existingPhotoIds(ids: string[]): Promise<Set<string>>;
  referencedKeys(keys: string[]): Promise<Set<string>>;
  photoCount(): Promise<number>;
  deleteKeys(
    keys: string[],
  ): Promise<{ deleted: number; failed: number; errorCodes: string[] }>;
};

export type SweepAgeBucket = "2d-7d" | "7d-30d" | "30d+";

export type SweepResult = {
  dryRun: boolean;
  scanned: number;
  unparsed: number;
  young: number;
  live: number;
  referenced: number;
  candidates: number;
  deleted: number;
  failed: number;
  errorCodes: string[];
  complete: boolean;
  aborted: null | "no_photos" | "orphan_ratio";
  byPrefix: { originals: number; derived: number };
  byAge: Record<SweepAgeBucket, number>;
};

const DAY_MS = 24 * 60 * 60 * 1000;
const DELETE_CHUNK = 1000;

// Objects each photo has under a prefix: one original, a thumbnail and a medium.
const KEYS_PER_PHOTO: Record<SweepPrefix, number> = { "originals/": 1, "derived/": 2 };

/**
 * IN-01: where today's scan of a prefix starts, as a Photo offset. 0 (from the
 * first key) while every photo's objects fit in one run's page budget;
 * otherwise it advances half a window per UTC day, wrapping at photoCount, so
 * consecutive windows overlap even when orphans take up to half the keys.
 */
export function sweepStartOffset(prefix: SweepPrefix, photoCount: number, nowMs: number): number {
  const windowPhotos = Math.floor((SWEEP_MAX_PAGES * SWEEP_PAGE_SIZE) / KEYS_PER_PHOTO[prefix]);
  if (photoCount <= windowPhotos) return 0;
  const stride = Math.max(1, Math.floor(windowPhotos / 2));
  const day = Math.floor(nowMs / DAY_MS);
  return (day * stride) % photoCount;
}

function ageBucket(ageMs: number): SweepAgeBucket {
  if (ageMs < 7 * DAY_MS) return "2d-7d";
  if (ageMs < 30 * DAY_MS) return "7d-30d";
  return "30d+";
}

export async function sweepOrphans(
  io: SweepIO,
  opts: { now?: Date; dryRun?: boolean } = {},
): Promise<SweepResult> {
  const nowMs = (opts.now ?? new Date()).getTime();
  const dryRun = opts.dryRun === true;
  const result: SweepResult = {
    dryRun,
    scanned: 0,
    unparsed: 0,
    young: 0,
    live: 0,
    referenced: 0,
    candidates: 0,
    deleted: 0,
    failed: 0,
    errorCodes: [],
    complete: true,
    aborted: null,
    byPrefix: { originals: 0, derived: 0 },
    byAge: { "2d-7d": 0, "7d-30d": 0, "30d+": 0 },
  };
  const candidateKeys: string[] = [];

  // Sorts one page of listed objects into the kept counts and the candidates.
  const examine = async (prefix: SweepPrefix, objects: SweepObject[]) => {
    const eligible: { key: string; photoId: string; prefix: "originals" | "derived"; ageMs: number }[] = [];
    for (const obj of objects) {
      result.scanned++;
      const parsed = obj.key.startsWith(prefix) ? parseSweepKey(obj.key) : null;
      if (!parsed || `${parsed.prefix}/` !== prefix) {
        result.unparsed++;
        continue;
      }
      const modified = obj.lastModified?.getTime();
      if (modified === undefined || Number.isNaN(modified) || nowMs - modified < SWEEP_MIN_AGE_MS) {
        result.young++;
        continue;
      }
      eligible.push({ key: obj.key, photoId: parsed.photoId, prefix: parsed.prefix, ageMs: nowMs - modified });
    }

    if (eligible.length > 0) {
      const found = await io.existingPhotoIds([...new Set(eligible.map((e) => e.photoId))]);
      const unmatched = eligible.filter((e) => !found.has(e.photoId));
      result.live += eligible.length - unmatched.length;
      const refs =
        unmatched.length > 0
          ? await io.referencedKeys(unmatched.map((e) => e.key))
          : new Set<string>();
      for (const e of unmatched) {
        if (refs.has(e.key)) {
          result.referenced++;
          continue;
        }
        result.candidates++;
        result.byPrefix[e.prefix]++;
        result.byAge[ageBucket(e.ageMs)]++;
        if (candidateKeys.length < SWEEP_MAX_DELETES) candidateKeys.push(e.key);
        else result.complete = false;
      }
    }
  };

  // Phase 1: bounded scan. No deletes; any rejection propagates and ends the run.
  const photoTotal = await io.photoCount();
  for (const prefix of SWEEP_PREFIXES) {
    const offset = sweepStartOffset(prefix, photoTotal, nowMs);
    const startAfter = offset > 0 ? await io.startKeyAt(prefix, offset) : undefined;
    // IN-01: from startAfter to the end, then from the start up to startAfter
    // (inclusive: S3 StartAfter excluded that key in the first pass).
    const passes: { from?: string; until?: string }[] = startAfter
      ? [{ from: startAfter }, { until: startAfter }]
      : [{}];
    let pages = 0;
    scan: for (const pass of passes) {
      let token: string | undefined;
      for (;;) {
        if (pages >= SWEEP_MAX_PAGES) {
          result.complete = false;
          break scan;
        }
        const page =
          !token && pass.from !== undefined
            ? await io.listPage(prefix, token, pass.from)
            : await io.listPage(prefix, token);
        pages++;

        let passDone = false;
        const objects: SweepObject[] = [];
        for (const obj of page.objects) {
          // Listing is in key order: past `until` is the part the first pass read.
          if (pass.until !== undefined && obj.key > pass.until) {
            passDone = true;
            break;
          }
          objects.push(obj);
        }
        await examine(prefix, objects);
        if (passDone || !page.nextToken) break;
        token = page.nextToken;
      }
    }
  }

  // Phase 2: wrong-database guards.
  if (result.candidates > 0) {
    if ((await io.photoCount()) === 0) {
      result.aborted = "no_photos";
    } else if (
      result.candidates >
      SWEEP_MAX_ORPHAN_RATIO * (result.live + result.referenced + result.candidates)
    ) {
      result.aborted = "orphan_ratio";
    }
  }

  // Phase 3: delete.
  if (!dryRun && result.aborted === null) {
    const codes = new Set<string>();
    for (let i = 0; i < candidateKeys.length; i += DELETE_CHUNK) {
      const chunk = candidateKeys.slice(i, i + DELETE_CHUNK);
      try {
        const out = await io.deleteKeys(chunk);
        result.deleted += out.deleted;
        result.failed += out.failed;
        for (const c of out.errorCodes) codes.add(c);
      } catch (err) {
        result.failed += chunk.length;
        codes.add(errorCode(err));
      }
    }
    result.errorCodes = [...codes];
  }

  return result;
}

/** R2 + Prisma adapter for sweepOrphans. */
export function createR2SweepIO(): SweepIO {
  return {
    async listPage(prefix, token, startAfter) {
      const out = await getS3Client().send(
        new ListObjectsV2Command({
          Bucket: process.env.R2_BUCKET,
          Prefix: prefix,
          ContinuationToken: token,
          ...(token || startAfter === undefined ? {} : { StartAfter: startAfter }),
          MaxKeys: SWEEP_PAGE_SIZE,
        }),
      );
      const objects: SweepObject[] = [];
      for (const item of out.Contents ?? []) {
        if (!item.Key) continue;
        objects.push({ key: item.Key, lastModified: item.LastModified });
      }
      const nextToken =
        out.IsTruncated === true && out.NextContinuationToken
          ? out.NextContinuationToken
          : undefined;
      return { objects, nextToken };
    },

    // No soft-delete filter on purpose: a trashed row still owns its objects,
    // so Trash and Restore keep them (Phase 50 D-07).
    async existingPhotoIds(ids) {
      if (ids.length === 0) return new Set<string>();
      const args = { where: { id: { in: ids } }, select: { id: true } };
      // Shared first: approving moves a photo from there to Photo, never back.
      const shared = await prisma.sharedPhoto.findMany(args);
      const rows = await prisma.photo.findMany(args);
      return new Set([...shared, ...rows].map((r) => r.id));
    },

    // Same rule: trashed rows count.
    async referencedKeys(keys) {
      if (keys.length === 0) return new Set<string>();
      const rows = await prisma.photo.findMany({
        where: {
          OR: [{ originalPath: { in: keys } }, { thumbnailPath: { in: keys } }],
        },
        select: { originalPath: true, thumbnailPath: true },
      });
      const wanted = new Set(keys);
      const hit = new Set<string>();
      for (const r of rows) {
        if (wanted.has(r.originalPath)) hit.add(r.originalPath);
        if (wanted.has(r.thumbnailPath)) hit.add(r.thumbnailPath);
      }
      return hit;
    },

    photoCount() {
      return prisma.photo.count();
    },

    // IN-01: originals/ keys are the stored originalPath; derived/ keys start
    // with derived/{id}, so `derived/{id}` sorts just before that photo's
    // objects. Trashed rows count, like every other lookup here.
    async startKeyAt(prefix, offset) {
      if (prefix === "originals/") {
        const rows = await prisma.photo.findMany({
          orderBy: { originalPath: "asc" },
          skip: offset,
          take: 1,
          select: { originalPath: true },
        });
        const key = rows[0]?.originalPath;
        return key?.startsWith(prefix) ? key : undefined;
      }
      const rows = await prisma.photo.findMany({
        orderBy: { id: "asc" },
        skip: offset,
        take: 1,
        select: { id: true },
      });
      return rows[0] ? `${prefix}${rows[0].id}` : undefined;
    },

    async deleteKeys(keys) {
      const out = await getS3Client().send(
        new DeleteObjectsCommand({
          Bucket: process.env.R2_BUCKET,
          Delete: { Objects: keys.map((Key) => ({ Key })), Quiet: false },
        }),
      );
      // A missing key is not a failure (same rule as deleteImageFiles).
      const real = (out.Errors ?? []).filter(
        (e) => e.Code !== "NoSuchKey" && e.Code !== "NotFound",
      );
      return {
        deleted: keys.length - real.length,
        failed: real.length,
        errorCodes: [...new Set(real.map((e) => errorCode({ Code: e.Code ?? "Unknown" })))],
      };
    },
  };
}
