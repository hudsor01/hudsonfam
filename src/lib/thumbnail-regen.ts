/**
 * Phase 43 (D-03): rebuild existing thumbnails at 800px from stored originals.
 * Dry-run by default. Never deletes. Sequential to keep memory flat.
 * Re-running is safe (same key, same output).
 */

import { resolveImageKey } from "@/lib/images";
import { errorCode } from "@/lib/error-summary";

export type RegenPhoto = { id: string; originalPath: string };
export type RegenStep = {
  id: string;
  sourceKey: string;
  targetKey: string;
  legacySource: boolean;
};
export type RegenIO = {
  listPhotos(cursor: string | null, take: number): Promise<RegenPhoto[]>;
  getObject(key: string): Promise<Buffer>;
  putObject(key: string, body: Buffer): Promise<void>;
  build(source: Buffer): Promise<{ data: Buffer; width: number; height: number }>;
  log(line: string): void;
};
export type RegenSummary = {
  total: number;
  written: number;
  wouldWrite: number;
  legacySource: number;
  failed: { id: string; error: string }[];
};

/** Env the backfill script needs; checked up front so a missing var is one clear error. */
export const REGEN_REQUIRED_ENV = [
  "DATABASE_URL",
  "R2_BUCKET",
  "R2_ENDPOINT",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
] as const;

/** Names (never values) of required vars that are unset or blank. */
export function missingRegenEnv(env: Record<string, string | undefined>): string[] {
  return REGEN_REQUIRED_ENV.filter((name) => !env[name]?.trim());
}

export function planThumbnailRegen(photo: RegenPhoto): RegenStep {
  return {
    id: photo.id,
    sourceKey: resolveImageKey(photo.id, "original", photo.originalPath),
    targetKey: resolveImageKey(photo.id, "thumbnail"),
    legacySource: photo.originalPath.startsWith("/data/"),
  };
}

export async function runThumbnailRegen(
  io: RegenIO,
  opts: { apply: boolean; pageSize?: number }
): Promise<RegenSummary> {
  const pageSize = opts.pageSize ?? 50;
  const summary: RegenSummary = {
    total: 0,
    written: 0,
    wouldWrite: 0,
    legacySource: 0,
    failed: [],
  };
  let cursor: string | null = null;

  for (;;) {
    const page = await io.listPhotos(cursor, pageSize);
    if (page.length === 0) break;

    for (const photo of page) {
      summary.total++;
      const step = planThumbnailRegen(photo);
      if (step.legacySource) summary.legacySource++;
      try {
        const source = await io.getObject(step.sourceKey);
        const built = await io.build(source);
        if (opts.apply) {
          await io.putObject(step.targetKey, built.data);
          summary.written++;
        } else {
          summary.wouldWrite++;
        }
        io.log(
          `${opts.apply ? "wrote" : "would write"} ${step.id} ${built.width}x${built.height} ${built.data.length} bytes${step.legacySource ? " (from medium)" : ""}`
        );
      } catch (err) {
        // Never log the raw message: SDK and network errors embed the R2 host,
        // and this output is pasted into SUMMARY files.
        const code = errorCode(err);
        summary.failed.push({ id: step.id, error: code });
        io.log(`failed ${step.id}: ${code}`);
      }
    }
    cursor = page[page.length - 1].id;
  }

  return summary;
}
