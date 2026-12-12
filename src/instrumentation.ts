/**
 * AUTHZ-08 (44-06): validate server env once per Node server instance. Skipped
 * on edge and during next build (CI and Vercel builds may lack runtime
 * secrets); throws on Vercel production/preview so a misconfigured scope fails
 * on the PR preview before merge.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.NEXT_PHASE === "phase-production-build") return;
  const { validateServerEnv } = await import("@/lib/env");
  validateServerEnv(process.env);
}
