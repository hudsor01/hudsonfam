import { describe, it, expect } from 'vitest';
import { prismaErrorCode, isTransactionConflict } from '@/lib/prisma-errors';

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

describe('isTransactionConflict', () => {
  const raw = (cause: Record<string, unknown>) => ({ code: 'P2010', meta: { driverAdapterError: { cause } } });

  it.each([
    ['P2034', { code: 'P2034' }],
    ['raw 40P01 (deadlock)', raw({ originalCode: '40P01' })],
    ['raw 40001 (serialization)', raw({ originalCode: '40001' })],
    ['raw TransactionWriteConflict', raw({ kind: 'TransactionWriteConflict' })],
  ])('is true for %s', (_label, input) => {
    expect(isTransactionConflict(input)).toBe(true);
  });

  it.each([
    [{ code: 'P2002' }],
    [{ code: 'P2010' }],
    [{ code: 'P2010', meta: null }],
    [raw({ originalCode: '42P01', kind: 'TableDoesNotExist' })],
    [{ code: 'P2025', meta: { driverAdapterError: { cause: { originalCode: '40P01' } } } }],
    [new Error('deadlock detected')],
    [null],
    [undefined],
    ['P2034'],
  ])('is false for %j', (input) => {
    expect(isTransactionConflict(input)).toBe(false);
  });
});
