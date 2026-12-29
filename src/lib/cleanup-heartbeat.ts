import "server-only";

// The daily purge-trash cron saves one small object after each clean run. The
// daily check in GitHub Actions reads its age through
// /api/health/trash-cleanup, so a cron that stops running, or is refused
// because CRON_SECRET is wrong, raises an alert instead of failing silently.
// The key is outside the prefixes the R2 orphan sweep deletes from.

import { HeadObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { errorCode } from "@/lib/error-summary";
import { getS3Client } from "@/lib/images";

const HEARTBEAT_KEY = "status/trash-cleanup";
/** Two missed daily runs. One miss is tolerated: the next run catches up. */
export const CLEANUP_STALE_MS = 49 * 60 * 60 * 1000;

const heartbeat = () => ({ Bucket: process.env.R2_BUCKET!, Key: HEARTBEAT_KEY });

export async function recordCleanupSuccess(): Promise<void> {
  await getS3Client().send(
    new PutObjectCommand({ ...heartbeat(), Body: "ok", ContentType: "text/plain" }),
  );
}

/** False when the last clean run is too old or was never recorded. */
export async function isCleanupCurrent(): Promise<boolean> {
  try {
    const { LastModified } = await getS3Client().send(new HeadObjectCommand(heartbeat()));
    return !!LastModified && Date.now() - LastModified.getTime() < CLEANUP_STALE_MS;
  } catch (err) {
    if (["NotFound", "NoSuchKey"].includes(errorCode(err))) return false;
    throw err;
  }
}
