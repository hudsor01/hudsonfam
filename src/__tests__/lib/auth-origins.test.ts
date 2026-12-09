import { describe, it, expect } from "vitest";
import {
  LEGACY_OAUTH_PROXY_CALLBACK_PATH,
  OAUTH_PROXY_COMPLETION_PATHS,
  PRODUCTION_URL,
  resolveAuthOrigins,
} from "@/lib/auth-origins";

describe("resolveAuthOrigins", () => {
  it("production: baseURL is PRODUCTION_URL, canonical origins only, proxy on", () => {
    const r = resolveAuthOrigins({
      NODE_ENV: "production",
      VERCEL_ENV: "production",
      VERCEL_URL: "hudsonfam-abc123-hudson-dev.vercel.app",
      BETTER_AUTH_URL: "https://www.thehudsonfam.com",
    });
    expect(r.baseURL).toBe(PRODUCTION_URL);
    expect(r.trustedOrigins).toEqual([
      "https://thehudsonfam.com",
      "https://www.thehudsonfam.com",
    ]);
    expect(r.oAuthProxy).toBe(true);
    expect(r.isProduction).toBe(true);
  });

  // The plugin sends previews' Google redirect_uri to PRODUCTION_URL while
  // production exchanges the code with its own baseURL; a different
  // BETTER_AUTH_URL host would make Google reject one leg.
  it.each([
    ["www", "https://www.thehudsonfam.com"],
    ["unset", undefined],
    ["stale vercel.app", "https://hudsonfam-hudson-dev.vercel.app"],
  ])("production baseURL ignores BETTER_AUTH_URL (%s)", (_label, BETTER_AUTH_URL) => {
    const r = resolveAuthOrigins({
      NODE_ENV: "production",
      VERCEL_ENV: "production",
      BETTER_AUTH_URL,
    });
    expect(r.baseURL).toBe(PRODUCTION_URL);
  });

  it("production disables both oauth-proxy hand-off routes (legacy + 1.7 completion)", () => {
    const r = resolveAuthOrigins({
      NODE_ENV: "production",
      VERCEL_ENV: "production",
      BETTER_AUTH_URL: "https://www.thehudsonfam.com",
    });
    expect(LEGACY_OAUTH_PROXY_CALLBACK_PATH).toBe("/oauth-proxy-callback");
    expect(OAUTH_PROXY_COMPLETION_PATHS).toEqual(["/callback/google/oauth-proxy"]);
    expect(r.disabledPaths).toEqual([
      "/oauth-proxy-callback",
      "/callback/google/oauth-proxy",
    ]);
  });

  it.each([
    ["preview", { NODE_ENV: "production", VERCEL_ENV: "preview", VERCEL_URL: "hudsonfam-x-hudson-dev.vercel.app" }],
    ["local dev", { NODE_ENV: "development", BETTER_AUTH_URL: "http://localhost:3000" }],
    ["non-Vercel production build", { NODE_ENV: "production", BETTER_AUTH_URL: "http://localhost:3000" }],
  ])("%s disables only the legacy hand-off path and is not production", (_label, env) => {
    const r = resolveAuthOrigins(env);
    expect(r.isProduction).toBe(false);
    expect(r.disabledPaths).toEqual(["/oauth-proxy-callback"]);
  });

  it("production never trusts the deployment's vercel.app host", () => {
    const r = resolveAuthOrigins({
      NODE_ENV: "production",
      VERCEL_ENV: "production",
      VERCEL_URL: "hudsonfam-abc123-hudson-dev.vercel.app",
      VERCEL_BRANCH_URL: "hudsonfam-git-main-hudson-dev.vercel.app",
      BETTER_AUTH_URL: "https://www.thehudsonfam.com",
    });
    expect(r.trustedOrigins.some((o) => o.includes("vercel.app"))).toBe(false);
  });

  it("preview: baseURL is the branch alias, branch + deployment hosts trusted, proxy on", () => {
    const r = resolveAuthOrigins({
      NODE_ENV: "production",
      VERCEL_ENV: "preview",
      VERCEL_URL: "hudsonfam-7z2w78rl6-hudson-dev.vercel.app",
      VERCEL_BRANCH_URL: "hudsonfam-git-milestone-v70-hardening-hudson-dev.vercel.app",
      // Even if an "All environments" BETTER_AUTH_URL leaks into Preview, the
      // preview must not claim the production origin as its own base.
      BETTER_AUTH_URL: "https://www.thehudsonfam.com",
    });
    expect(r.baseURL).toBe(
      "https://hudsonfam-git-milestone-v70-hardening-hudson-dev.vercel.app",
    );
    expect(r.trustedOrigins).toEqual([
      "https://thehudsonfam.com",
      "https://www.thehudsonfam.com",
      "https://hudsonfam-git-milestone-v70-hardening-hudson-dev.vercel.app",
      "https://hudsonfam-7z2w78rl6-hudson-dev.vercel.app",
    ]);
    expect(r.oAuthProxy).toBe(true);
  });

  it("preview without a branch alias falls back to the deployment host", () => {
    const r = resolveAuthOrigins({
      NODE_ENV: "production",
      VERCEL_ENV: "preview",
      VERCEL_URL: "hudsonfam-7z2w78rl6-hudson-dev.vercel.app",
    });
    expect(r.baseURL).toBe("https://hudsonfam-7z2w78rl6-hudson-dev.vercel.app");
    expect(r.trustedOrigins).toContain(
      "https://hudsonfam-7z2w78rl6-hudson-dev.vercel.app",
    );
  });

  it("preview ignores empty / malformed host values", () => {
    const r = resolveAuthOrigins({
      NODE_ENV: "production",
      VERCEL_ENV: "preview",
      VERCEL_URL: "evil.example.com/path",
      VERCEL_BRANCH_URL: "",
      BETTER_AUTH_URL: "https://www.thehudsonfam.com",
    });
    expect(r.trustedOrigins).toEqual([
      "https://thehudsonfam.com",
      "https://www.thehudsonfam.com",
    ]);
    // No usable preview host: fall back to the configured URL.
    expect(r.baseURL).toBe("https://www.thehudsonfam.com");
  });

  it("local dev: localhost trusted, proxy off (direct Google callback)", () => {
    const r = resolveAuthOrigins({
      NODE_ENV: "development",
      BETTER_AUTH_URL: "http://localhost:3000",
    });
    expect(r.baseURL).toBe("http://localhost:3000");
    expect(r.trustedOrigins).toContain("http://localhost:3000");
    expect(r.oAuthProxy).toBe(false);
  });

  it("localhost is never trusted in a production build", () => {
    for (const VERCEL_ENV of ["production", "preview"]) {
      const r = resolveAuthOrigins({
        NODE_ENV: "production",
        VERCEL_ENV,
        VERCEL_URL: "hudsonfam-x-hudson-dev.vercel.app",
      });
      expect(r.trustedOrigins).not.toContain("http://localhost:3000");
    }
  });

  it("production URL is the apex registered with Google (Phase 30 BETTER_AUTH_URL)", () => {
    expect(PRODUCTION_URL).toBe("https://thehudsonfam.com");
  });

  it("production pins the proxy's currentURL so its own www sign-ins are never proxied", () => {
    const r = resolveAuthOrigins({ NODE_ENV: "production", VERCEL_ENV: "production" });
    expect(r.oAuthProxyOptions).toEqual({
      productionURL: PRODUCTION_URL,
      currentURL: PRODUCTION_URL,
    });
  });

  it("previews leave currentURL to the request so the hand-off returns to the preview host", () => {
    const r = resolveAuthOrigins({
      NODE_ENV: "production",
      VERCEL_ENV: "preview",
      VERCEL_BRANCH_URL: "hudsonfam-git-x-hudson-dev.vercel.app",
    });
    expect(r.oAuthProxyOptions).toEqual({ productionURL: PRODUCTION_URL });
  });
});
