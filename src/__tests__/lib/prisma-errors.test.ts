import { describe, it, expect } from 'vitest';
import { prismaErrorCode } from '@/lib/prisma-errors';

describe('prismaErrorCode', () => {
  it.each(['P2002', 'P2003', 'P2025'])('returns %s', (code) => {
    expect(prismaErrorCode({ code })).toBe(code);
  });

  it.each([
    [{ code: 'P1001' }],
    [new Error('x')],
    [null],
    [undefined],
    ['P2025'],
    [{ code: 2025 }],
  ])('returns null for %j', (input) => {
    expect(prismaErrorCode(input)).toBeNull();
  });
});
