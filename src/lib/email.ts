import "server-only";
import { createHash, createHmac } from "node:crypto";
import { isIPv4, isIPv6 } from "node:net";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { normalizeEmail } from "@/lib/invite";
import { resolveAuthOrigins } from "@/lib/auth-origins";
import { EMAIL_FROM, EMAIL_TEMPLATES, type EmailKind } from "@/lib/email-templates";
import { SITE_URL } from "@/lib/site";
import { bumpWindowCounter } from "@/lib/window-counter";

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

const cleanUserName = (name: string | null | undefined): string =>
  (name ?? "")
    .replace(/[\u0000-\u001f\u007f-\u009f]/g, "")
    .trim()
    .slice(0, 80)
    .trim();

const escapeHtml = (text: string): string =>
  text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

/** Resend triple-brace variables do not HTML-escape, so escape here. */
export function escapeUserName(name: string | null | undefined): string {
  return escapeHtml(cleanUserName(name)) || "there";
}

/** D-24: never trust the caller's callbackURL. */
export function withVerifyCallback(url: string): string {
  const u = new URL(url);
  u.searchParams.set("callbackURL", VERIFY_CALLBACK);
  return u.toString();
}

/** Cap source for owner-triggered sends (invites): never shares a bucket with anonymous requesters. */
export const OWNER_SEND_SOURCE = "owner";
const UNKNOWN_SOURCE = "unknown";

function ipv6Prefix64(ip: string): string {
  const [head = "", tail = ""] = ip.toLowerCase().split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const groups = ip.includes("::")
    ? [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right]
    : left;
  return groups.slice(0, 4).map((g) => g.padStart(4, "0")).join(":") + "::/64";
}

/**
 * The requester's IP for the cap (D-33). Vercel overwrites `x-forwarded-for`
 * with the real client IP (no client-supplied IPs pass through), and sets
 * `x-vercel-forwarded-for`, which a proxy in front of Vercel cannot replace, so
 * that one wins. IPv6 is grouped by /64 like Better Auth's limiter. Anything
 * missing or malformed shares one "unknown" bucket.
 */
export function capSourceFromRequest(request: Request | undefined): string {
  const header =
    request?.headers.get("x-vercel-forwarded-for") ?? request?.headers.get("x-forwarded-for");
  const forwarded = header?.split(",")[0]?.trim() ?? "";
  const ip = forwarded.toLowerCase().startsWith("::ffff:") && isIPv4(forwarded.slice(7))
    ? forwarded.slice(7)
    : forwarded;
  if (isIPv4(ip)) return ip;
  if (isIPv6(ip)) return ipv6Prefix64(ip);
  return UNKNOWN_SOURCE;
}

export function recipientCapKey(email: string, source: string): string {
  // Never HMAC with an empty key: an unkeyed hash of an address is guessable.
  // A missing secret throws; consumeRecipientCap catches it and fails open.
  const secret = process.env.BETTER_AUTH_SECRET?.trim();
  if (!secret) throw new Error("BETTER_AUTH_SECRET is not set");
  return (
    "email|" +
    createHmac("sha256", secret)
      .update(normalizeEmail(email) + "|" + source)
      .digest("hex")
      .slice(0, 32)
  );
}

/**
 * Atomic per-recipient cap (D-23), keyed on recipient AND requester (D-33), so
 * one source spamming an address cannot use up that member's own budget.
 * true = allowed.
 */
export async function consumeRecipientCap(
  email: string,
  source: string,
  now: number = Date.now(),
): Promise<boolean> {
  try {
    const key = recipientCapKey(email, source);
    const count = await bumpWindowCounter(prisma, key, now + RECIPIENT_CAP_WINDOW_MS, now);
    return count <= RECIPIENT_CAP_MAX;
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

/** One send with one retry. The key makes a repeat of the same send a no-op at Resend. */
async function postEmail(
  payload: Record<string, unknown>,
  apiKey: string,
  idempotencyKey: string,
): Promise<SendResult> {
  const body = JSON.stringify({ from: EMAIL_FROM, ...payload });
  const init = (): RequestInit => ({
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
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

/** A plain email to the owner that links to the approval list. */
async function emailOwner(to: string, subject: string, line: string, idempotencyKey: string): Promise<SendResult> {
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key) return { ok: false, reason: "missing_key" };
  if (!z.email().safeParse(to).success) return { ok: false, reason: "invalid" };
  const url = `${SITE_URL}/dashboard/shared`;
  const text = `${line} Nothing appears on the site until you approve it.`;
  return postEmail(
    {
      to: [to],
      subject,
      text: `${text}\n\n${url}`,
      html: `<p>${escapeHtml(text)}</p><p><a href="${url}">See what was sent</a></p><p>${url}</p>`,
    },
    key,
    idempotencyKey,
  );
}

/**
 * The morning reminder that things are still waiting. `day` (YYYY-MM-DD) keeps
 * it to one a day.
 */
export function sendWaitingEmail(to: string, count: number, day: string): Promise<SendResult> {
  const what = count === 1 ? "1 thing is" : `${count} things are`;
  return emailOwner(
    to,
    `${what} waiting for you on The Hudson Family`,
    `${what} waiting for you to look at.`,
    `waiting/${day}`,
  );
}

/**
 * Tells the owner that something was just sent in. `from` is the account name of
 * a signed-in relative. Nothing typed on /share goes in: anyone can write there.
 */
export function sendNoticeEmail(to: string, send: string, from?: string | null): Promise<SendResult> {
  const name = cleanUserName(from);
  const what = name ? `${name} sent photos` : "Someone sent a photo or memory";
  return emailOwner(
    to,
    `${what} to The Hudson Family`,
    `${what} for you to look at.`,
    `notice/${createHash("sha256").update(send).digest("hex").slice(0, 40)}`,
  );
}

export async function sendTemplatedEmail(input: {
  kind: EmailKind;
  to: string;
  userName: string | null | undefined;
  actionUrl: string;
  token: string;
  /** Cap source: capSourceFromRequest(request) or OWNER_SEND_SOURCE (D-33). */
  source: string;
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

  if (!(await consumeRecipientCap(input.to, input.source))) return { ok: false, reason: "capped" };

  const idempotencyKey = `${input.kind}/${createHash("sha256").update(input.token).digest("hex").slice(0, 40)}`;
  return postEmail(
    {
      to: [input.to],
      template: {
        id: EMAIL_TEMPLATES[input.kind].alias,
        variables: {
          user_name: escapeUserName(input.userName),
          action_url: input.actionUrl,
        },
      },
    },
    key,
    idempotencyKey,
  );
}

function logSendFailure(kind: EmailKind, reason: SendFailureReason): void {
  if (reason === "capped") console.warn("[email] recipient cap reached", { kind });
  else console.error("[email] send failed", { kind, reason });
}

export async function sendAuthEmail(
  kind: Exclude<EmailKind, "invite">,
  data: { user: { email: string; name?: string | null }; url: string; token: string },
  request?: Request,
): Promise<void> {
  const actionUrl = kind === "verify" ? withVerifyCallback(data.url) : data.url;
  const result = await sendTemplatedEmail({
    kind,
    to: data.user.email,
    userName: data.user.name,
    actionUrl,
    token: data.token,
    source: capSourceFromRequest(request),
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
      source: OWNER_SEND_SOURCE,
    });
    if (result.ok) return true;
    logSendFailure("invite", result.reason);
    return false;
  } catch {
    console.error("[email] send failed", { kind: "invite", reason: "unexpected" });
    return false;
  }
}
