import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";

const sha256 = (value: string) => createHash("sha256").update(value).digest();

/**
 * True for Vercel Cron, which sends `Authorization: Bearer $CRON_SECRET`. Equal-length
 * digests are compared, so timing reveals nothing. An unset secret rejects everyone.
 */
export function isCronRequest(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  const given = request.headers.get("authorization") ?? "";
  return !!secret && timingSafeEqual(sha256(given), sha256(`Bearer ${secret}`));
}
