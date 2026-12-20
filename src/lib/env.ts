import "server-only";
import { z } from "zod";

/**
 * AUTHZ-08 (44-06): boot-time server env validation. Names only, never values.
 * Called from src/instrumentation.ts register(); tests call parseServerEnv with
 * a fabricated object (CI leaves DATABASE_URL unset).
 */

// D-05: required in every environment, local dev included. A missing key must
// stop the dev server at boot rather than silently skipping email.
export const ALWAYS_ENFORCED_SERVER_ENV = ["RESEND_API_KEY"] as const;

const required = z.string().trim().min(1);

export const SERVER_ENV_SCHEMA = z.object({
  DATABASE_URL: required,
  /**
   * IN-03 / Phase 50 D-13: at least 32 characters after trim. Better Auth 1.7.30
   * (validateSecret in better-auth/dist/context/create-context.mjs) only warns
   * below 32 characters and throws only for a missing or default secret, so this
   * boot check is the enforcement. Same rule as CRON_SECRET. The owner confirmed
   * the Vercel Production and Preview values before merge (plan 50-05 Task 2).
   */
  BETTER_AUTH_SECRET: z.string().trim().min(32),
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

// IN-02 / Phase 50 D-12: derived from the schema; a key is required when its
// schema rejects undefined. No second list.
export const REQUIRED_SERVER_ENV: readonly string[] = Object.freeze(
  Object.entries(SERVER_ENV_SCHEMA.shape)
    .filter(([, schema]) => !schema.safeParse(undefined).success)
    .map(([name]) => name),
);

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
