import "server-only";
import { after } from "next/server";
import { sendNoticeEmail } from "@/lib/email";
import { errorCode } from "@/lib/error-summary";
import prisma from "@/lib/prisma";
import { nextChicagoDayStart } from "@/lib/upload-limits";
import { bumpWindowCounter } from "@/lib/window-counter";

/**
 * Emails a day for each way in. Without a limit, junk on /share could use up the
 * day's email allowance, which invites and password resets share. Past it, the
 * dashboard and the morning email still say that something is waiting.
 */
export const NOTICE_DAILY_MAX = 20;

const DAY_MS = 86_400_000;

/**
 * Emails the owner that something was just sent in, once it is saved. Photos
 * arrive one request at a time, so `send` names the whole send: only its first
 * photo or memory emails. Runs after the answer, and never fails the send.
 */
export function tellOwner(notice: { via: "share" | "relative"; send: string; from?: string | null }): void {
  after(async () => {
    try {
      const now = new Date();
      const bump = (key: string, end: number) =>
        bumpWindowCounter(prisma, `notice|${key}`, end, now.getTime());
      if ((await bump(notice.send, now.getTime() + DAY_MS)) > 1) return;
      if ((await bump(notice.via, nextChicagoDayStart(now).getTime())) > NOTICE_DAILY_MAX) return;
      const result = await sendNoticeEmail(process.env.OWNER_EMAIL?.trim() ?? "", notice.send, notice.from);
      if (!result.ok) console.error("[email] owner notice failed", { reason: result.reason });
    } catch (err) {
      console.error("[email] owner notice failed", { code: errorCode(err) });
    }
  });
}
