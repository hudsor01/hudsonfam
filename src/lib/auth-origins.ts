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
 * preview) and skips proxying for its own same-origin sign-ins, so it has no
 * use for either hand-off route. disabledPaths is an exact string match on the
 * request pathname with the base path and trailing slashes stripped; it is not
 * percent-decoded or case-folded. On production:
 * - /callback/google/oauth-proxy (and with a trailing slash) 404s.
 * - Case or percent-encoded provider variants (/callback/Google/oauth-proxy,
 *   /callback/%67oogle/oauth-proxy) are not matched and still reach the 1.7
 *   completion route /callback/:id/oauth-proxy. There guardOAuthProxyCallback
 *   requires a pending state bound to this browser's signed state cookie, and
 *   the plugin rejects provider_mismatch because the undecoded :id never equals
 *   the payload's "google".
 * - The deprecated /oauth-proxy-callback is a static route, so every variant
 *   of it 404s (disabled path or no matching route).
 * The literal disabledPaths entries, the guard and the plugin's provider check
 * are layered; none of them alone is the control. Previews only need the 1.7
 * completion route, so /oauth-proxy-callback is disabled everywhere.
 */

/**
 * Production auth origin: the one host Google OAuth redirects to (the
 * registered `https://thehudsonfam.com/api/auth/callback/google`).
 */
export const PRODUCTION_URL = "https://thehudsonfam.com";

/**
 * The plugin's legacy profile hand-off endpoint (relative to /api/auth),
 * deprecated in Better Auth 1.7 but still served by the plugin. It skips the
 * 1.7 provider check and is not covered by guardOAuthProxyCallback; it bypasses
 * nothing only because it is disabled in every environment.
 */
export const LEGACY_OAUTH_PROXY_CALLBACK_PATH = "/oauth-proxy-callback";

/**
 * Literal paths (relative to /api/auth) of the Better Auth 1.7 completion route
 * /callback/:id/oauth-proxy, one per configured social provider. disabledPaths
 * matches the normalized request path exactly (not route templates, not
 * decoded, not case-folded), so these block the canonical paths only; variant
 * spellings still reach the route and are rejected by guardOAuthProxyCallback
 * and the plugin's provider check.
 */
export const OAUTH_PROXY_COMPLETION_PATHS = ["/callback/google/oauth-proxy"] as const;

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
    // The hand-off routes turn an encrypted profile into a session. Production
    // only forwards preview profiles from its /callback/:id hook and shares the
    // DB (pending OAuth states) with previews, so it must never complete a
    // hand-off: the canonical completion path 404s here, and variant spellings
    // that miss this exact match are rejected by the guard and the plugin's
    // provider check. Previews only need the 1.7 completion route; the legacy
    // route is off everywhere (D-13).
    disabledPaths: isProduction
      ? [LEGACY_OAUTH_PROXY_CALLBACK_PATH, ...OAUTH_PROXY_COMPLETION_PATHS]
      : [LEGACY_OAUTH_PROXY_CALLBACK_PATH],
    // Production's own sign-ins must skip the proxy even though they arrive on
    // www; previews resolve their current URL from the request.
    oAuthProxyOptions: isProduction
      ? { productionURL: PRODUCTION_URL, currentURL: PRODUCTION_URL }
      : { productionURL: PRODUCTION_URL },
  };
}
