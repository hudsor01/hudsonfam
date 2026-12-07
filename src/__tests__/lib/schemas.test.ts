import { describe, it, expect } from 'vitest';
import { collectionFormSchema, inviteFormSchema, memberRoleSchema } from '@/lib/schemas';
import { INVITE_EMAIL_ERROR } from '@/lib/action-result';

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

describe('inviteFormSchema', () => {
  it.each(['', '   ', 'not-an-email'])('rejects "%s" with the invite email copy', (email) => {
    const result = inviteFormSchema.safeParse({ email });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(INVITE_EMAIL_ERROR);
  });

  it('trims a valid email', () => {
    const result = inviteFormSchema.safeParse({ email: ' kid@example.com ' });
    expect(result.success).toBe(true);
    expect(result.data?.email).toBe('kid@example.com');
  });
});

describe('memberRoleSchema', () => {
  it.each(['member', 'admin'])('accepts %s', (role) => {
    expect(memberRoleSchema.safeParse(role).success).toBe(true);
  });

  it.each(['owner', '', 'superuser'])('rejects "%s"', (role) => {
    expect(memberRoleSchema.safeParse(role).success).toBe(false);
  });
});
