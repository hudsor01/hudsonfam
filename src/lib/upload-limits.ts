// Phase 43 (UPL-03, D-08..D-10): per-user upload limits counted from the Photo
// table (uploadedById + createdAt); no new table or package. Best-effort under
// concurrent requests, same stance as the Featured cap. The daily window is the
// America/Chicago calendar day (site display timezone, PROJECT.md).

import {
  UPLOAD_BURST_MAX,
  UPLOAD_BURST_WINDOW_MS,
  UPLOAD_COPY,
  UPLOAD_DAILY_MAX,
  type UploadLimitCode,
} from "@/lib/upload-constants";

export { UPLOAD_BURST_MAX, UPLOAD_BURST_WINDOW_MS, UPLOAD_DAILY_MAX };
export const UPLOAD_TIMEZONE = "America/Chicago";

const fmt = new Intl.DateTimeFormat("en-US", {
  timeZone: UPLOAD_TIMEZONE,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

function wall(d: Date) {
  const p: Record<string, string> = {};
  for (const x of fmt.formatToParts(d)) p[x.type] = x.value;
  return {
    y: +p.year,
    m: +p.month,
    d: +p.day,
    h: +p.hour,
    mi: +p.minute,
    s: +p.second,
  };
}

function offsetMs(d: Date): number {
  const w = wall(d);
  return (
    Date.UTC(w.y, w.m - 1, w.d, w.h, w.mi, w.s) -
    Math.floor(d.getTime() / 1000) * 1000
  );
}

/** Instant of the most recent America/Chicago midnight at or before `now`. */
export function chicagoDayStart(now: Date = new Date()): Date {
  const w = wall(now);
  const guess = Date.UTC(w.y, w.m - 1, w.d);
  let t = guess - offsetMs(new Date(guess));
  t = guess - offsetMs(new Date(t));
  return new Date(t);
}

/** Instant of the next America/Chicago midnight after `now`. */
export function nextChicagoDayStart(now: Date = new Date()): Date {
  return chicagoDayStart(
    new Date(chicagoDayStart(now).getTime() + 25 * 3_600_000),
  );
}

export type UploadCountClient = {
  photo: {
    count(args: {
      where: { uploadedById: string; createdAt: { gte: Date } };
    }): Promise<number>;
  };
};

export type UploadLimitResult = {
  error: string;
  code: UploadLimitCode;
  retryAfterSeconds: number;
};

/**
 * Bounds stored uploads (Photo rows), not decode attempts: rejected requests
 * never count. Per-account accounting of failed decodes is deferred to AUTHZ-08;
 * until then the per-request decode cost is capped by MAX_UPLOAD_INPUT_PIXELS.
 */
export async function checkUploadLimits(
  db: UploadCountClient,
  actor: { id: string; role: string },
  now: Date = new Date(),
): Promise<UploadLimitResult | null> {
  const burst = await db.photo.count({
    where: {
      uploadedById: actor.id,
      createdAt: { gte: new Date(now.getTime() - UPLOAD_BURST_WINDOW_MS) },
    },
  });
  if (burst >= UPLOAD_BURST_MAX) {
    return {
      error: UPLOAD_COPY.burstLimit,
      code: "burst_limit",
      retryAfterSeconds: UPLOAD_BURST_WINDOW_MS / 1000,
    };
  }
  if (actor.role !== "owner") {
    const day = await db.photo.count({
      where: {
        uploadedById: actor.id,
        createdAt: { gte: chicagoDayStart(now) },
      },
    });
    if (day >= UPLOAD_DAILY_MAX) {
      return {
        error: UPLOAD_COPY.dailyLimit,
        code: "daily_limit",
        retryAfterSeconds: Math.max(
          1,
          Math.ceil((nextChicagoDayStart(now).getTime() - now.getTime()) / 1000),
        ),
      };
    }
  }
  return null;
}
