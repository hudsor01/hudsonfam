import type { NextConfig } from "next";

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
