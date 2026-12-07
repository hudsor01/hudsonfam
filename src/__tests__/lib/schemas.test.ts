import { describe, it, expect } from 'vitest';
import { collectionFormSchema } from '@/lib/schemas';

describe('collectionFormSchema', () => {
  it('rejects a whitespace-only title', () => {
    const result = collectionFormSchema.safeParse({ title: '   ' });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe('Title is required');
  });

  it('accepts a non-blank title', () => {
    expect(collectionFormSchema.safeParse({ title: 'Lake Trip' }).success).toBe(true);
  });
});
