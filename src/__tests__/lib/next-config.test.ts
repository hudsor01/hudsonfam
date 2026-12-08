// @vitest-environment node
// D-12: Next 16.5 agent features stay off. agentRules writes a managed
// AGENTS.md block during next dev; experimental.agentUpgrade adds an upgrade
// block in dev and an upgrade nudge during next build (including on Vercel).
// SEC-05 (42-06) adds its image-optimizer guard to this same file.
import { describe, it, expect } from 'vitest';
import nextConfig from '../../../next.config';

describe('next.config agent features (D-12)', () => {
  it('disables the managed AGENTS.md rules block', () => {
    expect(nextConfig.agentRules).toBe(false);
  });

  it('disables the agent upgrade nudge', () => {
    expect(nextConfig.experimental?.agentUpgrade).toBe(false);
  });

  it('keeps the 10mb Server Action body limit for photo uploads', () => {
    expect(nextConfig.experimental?.serverActions?.bodySizeLimit).toBe('10mb');
  });
});
