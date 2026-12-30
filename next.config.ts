import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

// Static CSP, no nonce: nonces force dynamic rendering, which is incompatible
// with PPR / cacheComponents. Anything the site loads from another address must
// be added here, or browsers block it. HSTS is Vercel's default on the custom
// domain, so it is deliberately not set here.
const CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "worker-src 'self' blob:",
  "media-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  // Transpile MDX package for server components
  transpilePackages: ["next-mdx-remote"],

  // /_next/image is never used: every <Image> loads a pre-made R2 derivative
  // through /api/images. Disabling the optimizer removes its attack surface
  // (SEC-05).
  images: {
    unoptimized: true,
  },

  // Disable x-powered-by header
  poweredByHeader: false,

  // Enable React strict mode
  reactStrictMode: true,

  // 308 permanent redirects for removed public routes (D-02)
  async redirects() {
    return [
      // The tree is edited on its own page now.
      { source: "/dashboard/family-tree", destination: "/family-tree", permanent: true },
      { source: "/dashboard/family-tree/new", destination: "/family-tree", permanent: true },
      {
        source: "/dashboard/family-tree/:id",
        destination: "/family-tree?person=:id",
        permanent: true,
      },
      {
        source: "/blog",
        destination: "/",
        permanent: true,
      },
      {
        source: "/blog/:slug*",
        destination: "/",
        permanent: true,
      },
      {
        source: "/family",
        destination: "/",
        permanent: true,
      },
    ];
  },

  // Site-wide security headers (SEC-04, D-13)
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value:
              "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()",
          },
        ],
      },
      // IN-01 / Phase 50 D-11: self-hosted Next applies config headers before
      // the handler and skips handler headers that are already set, so this
      // enforced site-wide CSP must not match the placeholder route, whose own
      // CSP is stricter (default-src 'none' ... sandbox). On Vercel the route
      // value already wins, so production behavior is unchanged.
      {
        source: "/:path((?!api/images/placeholder/).*)",
        headers: [
          { key: "Content-Security-Policy", value: CSP },
        ],
      },
    ];
  },

  // Cache Components (Next.js 16): caching is explicit + opt-in. All dynamic
  // code runs at request time by default; cacheable work is marked with the
  // `'use cache'` directive (+ cacheLife/cacheTag). Also enables Partial
  // Prerendering — static shells stream dynamic holes wrapped in <Suspense>.
  cacheComponents: true,

  // Next 16.5 warns when cacheComponents is set without partialPrefetching.
  // false pins the existing prefetch behavior (dynamic data included), which
  // is identical to leaving it unset; adopting Partial Prefetching is a
  // separate behavior change.
  partialPrefetching: false,

  // Next 16.3+ writes a managed AGENTS.md block during next dev; the project
  // does not use it (D-12).
  agentRules: false,

  // Experimental features
  experimental: {
    // Next 16.4+ adds an upgrade block in dev and runs an upgrade nudge during
    // next build, including on Vercel (D-12).
    agentUpgrade: false,
    // Phase 43: no Server Action receives a file (uploads go to POST /api/photos), so the framework default Server Action body limit applies.
    // Persist Turbopack dev compiler artifacts to disk between restarts.
    turbopackFileSystemCacheForDev: true,
  },
};

export default nextConfig;
