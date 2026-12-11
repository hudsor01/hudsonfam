// @vitest-environment node
// D-12: Next 16.5 agent features stay off. agentRules writes a managed
// AGENTS.md block during next dev; experimental.agentUpgrade adds an upgrade
// block in dev and an upgrade nudge during next build (including on Vercel).
// SEC-05 (42-06) adds its image-optimizer guard to this same file.
// Phase 43: the 10mb Server Action body limit override is removed (uploads use POST /api/photos).
import { describe, it, expect } from 'vitest';
import nextConfig from '../../../next.config';

describe('next.config agent features (D-12)', () => {
  it('disables the managed AGENTS.md rules block', () => {
    expect(nextConfig.agentRules).toBe(false);
  });

  it('disables the agent upgrade nudge', () => {
    expect(nextConfig.experimental?.agentUpgrade).toBe(false);
  });

  it('uses the default Server Action body limit (Phase 43)', () => {
    expect(nextConfig.experimental?.serverActions?.bodySizeLimit).toBeUndefined();
  });
});

// SEC-05 (D-10): /_next/image is never used: every <Image> loads a pre-made R2
// derivative through /api/images, so the optimizer stays disabled with no
// remote sources. The only extra key allowed is the A1 fallback
// `localPatterns: []` (applied in 42-08 only if the Vercel preview probe
// still returns an image).
describe('next.config images (SEC-05)', () => {
  it('disables the /_next/image optimizer', () => {
    expect(nextConfig.images?.unoptimized).toBe(true);
  });

  it('has no remotePatterns, formats, domains, loader or qualities', () => {
    const extraKeys = Object.keys(nextConfig.images ?? {}).filter(
      (key) => key !== 'unoptimized' && key !== 'localPatterns',
    );
    expect(extraKeys).toEqual([]);
  });

  it('allows localPatterns only as the empty A1 fallback', () => {
    const localPatterns = nextConfig.images?.localPatterns;
    if (localPatterns !== undefined) {
      expect(localPatterns).toEqual([]);
    }
  });
});
