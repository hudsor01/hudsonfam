import "server-only";
import { createHash, createHmac, randomUUID } from "node:crypto";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { normalizeEmail } from "@/lib/invite";
import { resolveAuthOrigins } from "@/lib/auth-origins";
import { EMAIL_FROM, EMAIL_TEMPLATES, type EmailKind } from "@/lib/email-templates";

/**
 * Resend transport (D-01/D-02): plain fetch, no SDK. Sends by hosted-template
 * alias (D-08). Never logs addresses, URLs, tokens or the API key.
 */

export type SendFailureReason =
  | "missing_key"
  | "invalid"
  | "capped"
  | "auth"
  | "rate_limited"
  | "quota"
  | "provider"
  | "network";

export type SendResult = { ok: true; id: string } | { ok: false; reason: SendFailureReason };

export const RECIPIENT_CAP_MAX = 3;
export const RECIPIENT_CAP_WINDOW_MS = 3_600_000;

const RESEND_URL = "https://api.resend.com/emails";
const VERIFY_CALLBACK = "/verify/complete";

/** Resend triple-brace variables do not HTML-escape, so escape here. */
export function escapeUserName(name: string | null | undefined): string {
  const cleaned = (name ?? "")
    .replace(/[\u0000-\u001f\u007f-\u009f]/g, "")
    .trim()
    .slice(0, 80)
    .trim();
  if (!cleaned) return "there";
  return cleaned
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** D-24: never trust the caller's callbackURL. */
export function withVerifyCallback(url: string): string {
  const u = new URL(url);
  u.searchParams.set("callbackURL", VERIFY_CALLBACK);
  return u.toString();
}

export function recipientCapKey(email: string): string {
  // Never HMAC with an empty key: an unkeyed hash of an address is guessable.
  // A missing secret throws; consumeRecipientCap catches it and fails open.
  const secret = process.env.BETTER_AUTH_SECRET?.trim();
  if (!secret) throw new Error("BETTER_AUTH_SECRET is not set");
  return (
    "email|" +
    createHmac("sha256", secret)
      .update(normalizeEmail(email))
      .digest("hex")
      .slice(0, 32)
  );
}

/**
 * Atomic per-recipient cap (D-23). true = allowed.
 * `lastRequest` holds the window END for these rows: Better Auth's DB limiter
 * prunes rows with lastRequest < now - longest window (60 s), so storing the
 * window end keeps the row alive for the full hour. Better Auth only reads
 * `ip|path` keys, so the `email|` namespace never collides.
 */
export async function consumeRecipientCap(
  email: string,
  now: number = Date.now(),
): Promise<boolean> {
  try {
    const key = recipientCapKey(email);
    const id = randomUUID();
    const expiry = BigInt(now + RECIPIENT_CAP_WINDOW_MS);
    const nowBig = BigInt(now);
    const rows = await prisma.$queryRaw<{ count: number }[]>`
      INSERT INTO "rateLimit" ("id", "key", "count", "lastRequest") VALUES (${id}, ${key}, 1, ${expiry})
      ON CONFLICT ("key") DO UPDATE SET
        "count" = CASE WHEN "rateLimit"."lastRequest" <= ${nowBig} THEN 1 ELSE "rateLimit"."count" + 1 END,
        "lastRequest" = CASE WHEN "rateLimit"."lastRequest" <= ${nowBig} THEN ${expiry} ELSE "rateLimit"."lastRequest" END
      RETURNING "count"`;
    return Number(rows[0]?.count ?? 1) <= RECIPIENT_CAP_MAX;
  } catch {
    console.error("[email] recipient cap unavailable");
    return true;
  }
}

function mapStatus(status: number, name: string | undefined): SendFailureReason {
  if (status === 429) {
    return name === "daily_quota_exceeded" || name === "monthly_quota_exceeded"
      ? "quota"
      : "rate_limited";
  }
  if (status === 400 || status === 422) return "invalid";
  if (status === 401 || status === 403) return "auth";
  return "provider";
}

export async function sendTemplatedEmail(input: {
  kind: EmailKind;
  to: string;
  userName: string | null | undefined;
  actionUrl: string;
  token: string;
}): Promise<SendResult> {
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key) return { ok: false, reason: "missing_key" };

  if (!z.email().safeParse(input.to).success) return { ok: false, reason: "invalid" };
  try {
    const proto = new URL(input.actionUrl).protocol;
    if (proto !== "https:" && proto !== "http:") return { ok: false, reason: "invalid" };
  } catch {
    return { ok: false, reason: "invalid" };
  }

  if (!(await consumeRecipientCap(input.to))) return { ok: false, reason: "capped" };

  const idempotencyKey = `${input.kind}/${createHash("sha256").update(input.token).digest("hex").slice(0, 40)}`;
  const body = JSON.stringify({
    from: EMAIL_FROM,
    to: [input.to],
    template: {
      id: EMAIL_TEMPLATES[input.kind].alias,
      variables: {
        user_name: escapeUserName(input.userName),
        action_url: input.actionUrl,
      },
    },
  });
  const init = (): RequestInit => ({
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      "Idempotency-Key": idempotencyKey,
    },
    body,
    signal: AbortSignal.timeout(8000),
  });

  let res: Response | null = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      res = await fetch(RESEND_URL, init());
    } catch {
      res = null;
      continue;
    }
    if (res.status < 500) break;
  }
  if (!res) return { ok: false, reason: "network" };

  let json: unknown = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }
  const rec = (json && typeof json === "object" ? json : {}) as { id?: unknown; name?: unknown };

  if (res.status >= 200 && res.status < 300) {
    return { ok: true, id: typeof rec.id === "string" ? rec.id : "" };
  }
  return {
    ok: false,
    reason: mapStatus(res.status, typeof rec.name === "string" ? rec.name : undefined),
  };
}

function logSendFailure(kind: EmailKind, reason: SendFailureReason): void {
  if (reason === "capped") console.warn("[email] recipient cap reached", { kind });
  else console.error("[email] send failed", { kind, reason });
}

export async function sendAuthEmail(
  kind: Exclude<EmailKind, "invite">,
  data: { user: { email: string; name?: string | null }; url: string; token: string },
): Promise<void> {
  const actionUrl = kind === "verify" ? withVerifyCallback(data.url) : data.url;
  const result = await sendTemplatedEmail({
    kind,
    to: data.user.email,
    userName: data.user.name,
    actionUrl,
    token: data.token,
  });
  if (result.ok) return;
  if (result.reason === "missing_key") throw new Error("RESEND_API_KEY is not set");
  logSendFailure(kind, result.reason);
  if (result.reason === "capped") return;
  throw new Error("Email send failed: " + result.reason);
}

/**
 * D-30: the invite link uses the same origin as the auth emails: the
 * production host, or the preview's own host. null when no origin is known.
 */
export function inviteSignupUrl(token: string): string | null {
  const base = resolveAuthOrigins(process.env).baseURL;
  if (!base) return null;
  const url = new URL("/signup", base);
  url.searchParams.set("token", token);
  return url.toString();
}

/**
 * D-29/D-31: emails an invite link. Owner-only, so the outcome is returned
 * (true = sent) rather than hidden. Never throws: the invite already exists.
 */
export async function sendInviteEmail(to: string, url: string, token: string): Promise<boolean> {
  try {
    const result = await sendTemplatedEmail({
      kind: "invite",
      to,
      userName: null,
      actionUrl: url,
      token,
    });
    if (result.ok) return true;
    logSendFailure("invite", result.reason);
    return false;
  } catch {
    console.error("[email] send failed", { kind: "invite", reason: "unexpected" });
    return false;
  }
}
