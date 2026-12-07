/**
 * Resolves Better Auth's base URL, trusted origins, OAuth-proxy switch and
 * disabled paths from the environment (D-20). Pure so it can be unit-tested
 * without Better Auth.
 *
 * - Production: base URL is PRODUCTION_URL, never BETTER_AUTH_URL. The plugin
 *   sends previews' Google redirect_uri to PRODUCTION_URL, and production
 *   exchanges the code with its own base URL; both must be the same host or
 *   Google rejects one leg, so there is exactly one source for it. Only the
 *   canonical hosts are trusted (never the deployment's *.vercel.app host).
 *   PRODUCTION_URL is the apex, the Google redirect origin registered in
 *   Phase 30; the apex 308s to www at the Vercel edge, so the browser lands on
 *   the www callback carrying the code, exactly as production works today.
 *   Users browse on www, so production pins the plugin's currentURL to
 *   PRODUCTION_URL; otherwise its www sign-ins would not match productionURL
 *   and production would proxy its own sign-ins.
 * - Vercel preview: base URL is the branch alias (VERCEL_BRANCH_URL), with the
 *   per-deployment host (VERCEL_URL) also trusted. Both come from Vercel system
 *   env, so no per-branch configuration is needed.
 * - Local dev: base URL from BETTER_AUTH_URL; localhost trusted; OAuth proxy
 *   off (direct Google callback).
 *
 * The OAuth proxy routes preview Google sign-in through PRODUCTION_URL's
 * registered callback. Production runs the plugin only for its /callback/:id
 * hook (it decrypts the proxied state and hands the profile back to the
 * preview) and skips proxying for its own same-origin sign-ins, so it never
 * needs /oauth-proxy-callback: that endpoint is disabled there.
 */

/**
 * Production auth origin: the one host Google OAuth redirects to (the
 * registered `https://thehudsonfam.com/api/auth/callback/google`).
 */
export const PRODUCTION_URL = "https://thehudsonfam.com";

/** The plugin's profile hand-off endpoint (relative to /api/auth). */
export const OAUTH_PROXY_CALLBACK_PATH = "/oauth-proxy-callback";

const CANONICAL_ORIGINS = [
  "https://thehudsonfam.com",
  "https://www.thehudsonfam.com",
] as const;

const LOCAL_ORIGIN = "http://localhost:3000";

// Vercel system env hosts are bare hostnames (no scheme, path or port).
const HOSTNAME_RE = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i;

type AuthEnv = {
  NODE_ENV?: string;
  VERCEL_ENV?: string;
  VERCEL_URL?: string;
  VERCEL_BRANCH_URL?: string;
  BETTER_AUTH_URL?: string;
};

type AuthOrigins = {
  baseURL: string | undefined;
  trustedOrigins: string[];
  oAuthProxy: boolean;
  isProduction: boolean;
  disabledPaths: string[];
  oAuthProxyOptions: { productionURL: string; currentURL?: string };
};

function hostOrigin(host: string | undefined): string | null {
  if (!host || !HOSTNAME_RE.test(host)) return null;
  return `https://${host.toLowerCase()}`;
}

export function resolveAuthOrigins(env: AuthEnv): AuthOrigins {
  const isProduction = env.VERCEL_ENV === "production";
  const isPreview = env.VERCEL_ENV === "preview";
  const previewOrigins = isPreview
    ? [hostOrigin(env.VERCEL_BRANCH_URL), hostOrigin(env.VERCEL_URL)].filter(
        (o): o is string => o !== null,
      )
    : [];
  const uniquePreviewOrigins = [...new Set(previewOrigins)];

  return {
    baseURL: isProduction
      ? PRODUCTION_URL
      : (uniquePreviewOrigins[0] ?? env.BETTER_AUTH_URL),
    trustedOrigins: [
      ...CANONICAL_ORIGINS,
      ...uniquePreviewOrigins,
      ...(env.NODE_ENV !== "production" ? [LOCAL_ORIGIN] : []),
    ],
    // On Vercel only (production + preview); local dev keeps the direct
    // localhost Google callback.
    oAuthProxy: isProduction || isPreview,
    isProduction,
    // The hand-off endpoint turns an encrypted profile into a session; it is
    // only needed on the preview that started the sign-in, never production.
    disabledPaths: isProduction ? [OAUTH_PROXY_CALLBACK_PATH] : [],
    // Production's own sign-ins must skip the proxy even though they arrive on
    // www; previews resolve their current URL from the request.
    oAuthProxyOptions: isProduction
      ? { productionURL: PRODUCTION_URL, currentURL: PRODUCTION_URL }
      : { productionURL: PRODUCTION_URL },
  };
}
