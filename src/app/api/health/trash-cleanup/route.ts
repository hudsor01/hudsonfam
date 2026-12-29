import { connection, NextResponse } from "next/server";
import { isCleanupCurrent } from "@/lib/cleanup-heartbeat";
import { errorCode } from "@/lib/error-summary";
import { NO_STORE_HEADERS } from "@/lib/image-cache";

/**
 * Whether the daily trash cleanup is still running. Read by the daily check
 * (scripts/site-check.mjs). Public, so it says ok, stale or unknown and nothing
 * else. An ok answer is cached briefly so repeated requests do not reach R2.
 */
export async function GET() {
  await connection();
  try {
    if (await isCleanupCurrent()) {
      return NextResponse.json(
        { status: "ok" },
        {
          headers: {
            "Cache-Control": "public, max-age=0, must-revalidate",
            "Vercel-CDN-Cache-Control": "public, max-age=300",
          },
        },
      );
    }
    return NextResponse.json({ status: "stale" }, { status: 503, headers: NO_STORE_HEADERS });
  } catch (err) {
    console.error("trash-cleanup status: read failed", { code: errorCode(err) });
    return NextResponse.json({ status: "unknown" }, { status: 503, headers: NO_STORE_HEADERS });
  }
}
