import "server-only";
import { z } from "zod";

/**
 * AUTHZ-08 (44-06): boot-time server env validation. Names only, never values.
 * Called from src/instrumentation.ts register(); tests call parseServerEnv with
 * a fabricated object (CI leaves DATABASE_URL unset).
 */

export const REQUIRED_SERVER_ENV = [
  "DATABASE_URL",
  "BETTER_AUTH_SECRET",
  "GOOGLE_CLIENT_ID",
  "GOOGLE_CLIENT_SECRET",
  "R2_ENDPOINT",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "R2_BUCKET",
  "RESEND_API_KEY",
] as const;

// D-05: required in every environment, local dev included. A missing key must
// stop the dev server at boot rather than silently skipping email.
export const ALWAYS_ENFORCED_SERVER_ENV = ["RESEND_API_KEY"] as const;

const required = z.string().trim().min(1);

export const SERVER_ENV_SCHEMA = z.object({
  DATABASE_URL: required,
  BETTER_AUTH_SECRET: required,
  GOOGLE_CLIENT_ID: required,
  GOOGLE_CLIENT_SECRET: required,
  R2_ENDPOINT: z.url(),
  R2_ACCESS_KEY_ID: required,
  R2_SECRET_ACCESS_KEY: required,
  R2_BUCKET: required,
  RESEND_API_KEY: required,
  OWNER_EMAIL: z.string().optional(),
  BETTER_AUTH_URL: z.string().optional(),
  /**
   * DATA-06 / D-09: bearer secret Vercel Cron sends to /api/cron/purge-trash.
   * Optional so previews and local dev boot without it; the cron route fails
   * closed (401) when it is unset. The owner sets it in Vercel Production
   * (plan 47-18). When present it must be at least 32 characters (the runbook uses `openssl rand -hex 32`).
   */
  CRON_SECRET: z.string().trim().min(32).optional(),
});

type EnvRecord = Record<string, string | undefined>;

export function parseServerEnv(env: EnvRecord): { ok: true } | { ok: false; invalid: string[] } {
  const result = SERVER_ENV_SCHEMA.safeParse(env);
  if (result.success) return { ok: true };
  const names = new Set<string>();
  for (const issue of result.error.issues) {
    const name = issue.path[0];
    if (typeof name === "string") names.add(name);
  }
  return { ok: false, invalid: [...names].sort() };
}

export function validateServerEnv(env: EnvRecord): void {
  const result = parseServerEnv(env);
  if (result.ok) return;
  const msg = `Missing or invalid server env vars: ${result.invalid.join(", ")}`;
  const alwaysEnforced = result.invalid.some((n) =>
    (ALWAYS_ENFORCED_SERVER_ENV as readonly string[]).includes(n),
  );
  if (env.VERCEL_ENV === "production" || env.VERCEL_ENV === "preview" || alwaysEnforced) {
    throw new Error(msg);
  }
  console.warn("[env] " + msg);
}
