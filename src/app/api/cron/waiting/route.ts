import { NextRequest, NextResponse } from "next/server";
import { isCronRequest } from "@/lib/cron-auth";
import { sendWaitingEmail } from "@/lib/email";
import { NO_STORE_HEADERS } from "@/lib/image-cache";
import { waitingCount } from "@/lib/shared-items";
import { UPLOAD_TIMEZONE } from "@/lib/upload-limits";

/**
 * GET /api/cron/waiting: each morning (vercel.json), emails the owner if
 * anything is still waiting. At most one a day. The email about a new send goes
 * out when it arrives (src/lib/owner-notice.ts).
 */
export async function GET(request: NextRequest) {
  const answer = (body: object, status = 200) =>
    NextResponse.json(body, { status, headers: NO_STORE_HEADERS });
  if (!isCronRequest(request)) return answer({ error: "Unauthorized" }, 401);

  const waiting = await waitingCount();
  if (waiting === 0) return answer({ waiting, sent: false });

  const day = new Intl.DateTimeFormat("en-CA", { timeZone: UPLOAD_TIMEZONE }).format(new Date());
  const result = await sendWaitingEmail(process.env.OWNER_EMAIL?.trim() ?? "", waiting, day);
  if (!result.ok) {
    console.error("[email] waiting reminder failed", { reason: result.reason });
    return answer({ waiting, sent: false }, 502);
  }
  return answer({ waiting, sent: true });
}
